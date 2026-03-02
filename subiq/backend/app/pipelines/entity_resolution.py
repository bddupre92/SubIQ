"""
Entity Resolution Engine

Matches contractor records across data sources into unified profiles.
Stage 1: Deterministic matching (EIN, license number)
Stage 2: Fuzzy matching (name similarity + location proximity)
Stage 3: (Future) ML-based deduplication

This is the most critical technical component. Get this right and the
SubIQ score is meaningful. Get it wrong and scores are noise.
"""
import re
from thefuzz import fuzz
import structlog

logger = structlog.get_logger()

# Common suffixes to strip for matching
BUSINESS_SUFFIXES = re.compile(
    r'\b(LLC|L\.L\.C|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|'
    r'LTD|LIMITED|LP|L\.P|LLP|L\.L\.P|PC|P\.C|PLLC|DBA|'
    r'CONTRACTORS?|CONSTRUCTION|SERVICES?|SOLUTIONS?|'
    r'ENTERPRISES?|GROUP|HOLDINGS?|ASSOCIATES?)\b\.?',
    re.IGNORECASE
)

NOISE_CHARS = re.compile(r'[^a-zA-Z0-9\s]')
MULTI_SPACE = re.compile(r'\s+')


def normalize_name(name: str) -> str:
    """
    Normalize a business name for matching.

    Examples:
        "ACE Electric, LLC" -> "ace electric"
        "A.C.E. Electrical Services Inc." -> "ace electrical"
        "Ace Electric LLC dba Ace Power" -> "ace electric"
    """
    if not name:
        return ""

    result = name.upper()

    # Remove everything after "DBA" (separate entity)
    dba_idx = result.find(" DBA ")
    if dba_idx > 0:
        result = result[:dba_idx]

    # Remove business suffixes
    result = BUSINESS_SUFFIXES.sub("", result)

    # Remove noise characters
    result = NOISE_CHARS.sub(" ", result)

    # Collapse whitespace
    result = MULTI_SPACE.sub(" ", result).strip().lower()

    return result


def extract_dba_names(name: str) -> list[str]:
    """Extract DBA (doing business as) names from a business name."""
    dbas = []
    patterns = [
        r'(?:DBA|D/B/A|D\.B\.A\.?|DOING BUSINESS AS)\s+(.+)',
        r'(?:AKA|A/K/A|A\.K\.A\.?|ALSO KNOWN AS)\s+(.+)',
    ]
    for pattern in patterns:
        match = re.search(pattern, name, re.IGNORECASE)
        if match:
            dba = normalize_name(match.group(1))
            if dba and len(dba) > 2:
                dbas.append(dba)
    return dbas


def name_similarity(name1: str, name2: str) -> float:
    """
    Calculate similarity between two normalized business names.
    Returns 0.0 to 1.0.

    Uses a combination of:
    - Token sort ratio (handles word order differences)
    - Partial ratio (handles one name being a substring)
    """
    if not name1 or not name2:
        return 0.0

    # Exact match
    if name1 == name2:
        return 1.0

    # Token sort handles word order: "smith electric" vs "electric smith"
    token_score = fuzz.token_sort_ratio(name1, name2) / 100.0

    # Partial handles substrings: "ace electric" vs "ace electrical services"
    partial_score = fuzz.partial_ratio(name1, name2) / 100.0

    # Weighted combination favoring token sort
    return (token_score * 0.7) + (partial_score * 0.3)


def location_match(
    state1: str | None, state2: str | None,
    city1: str | None, city2: str | None,
    zip1: str | None, zip2: str | None,
) -> float:
    """
    Calculate location similarity. Returns 0.0 to 1.0.
    Same ZIP = 1.0, same city+state = 0.8, same state = 0.3
    """
    if not state1 or not state2:
        return 0.0

    state1 = state1.upper().strip()
    state2 = state2.upper().strip()

    if state1 != state2:
        return 0.0

    # Same state
    score = 0.3

    # Check ZIP match
    if zip1 and zip2:
        z1 = zip1[:5].strip()
        z2 = zip2[:5].strip()
        if z1 == z2:
            return 1.0
        if z1[:3] == z2[:3]:  # Same ZIP-3 area
            score = max(score, 0.7)

    # Check city match
    if city1 and city2:
        c1 = city1.upper().strip()
        c2 = city2.upper().strip()
        if c1 == c2:
            score = max(score, 0.8)
        elif fuzz.ratio(c1, c2) > 85:  # Handle typos
            score = max(score, 0.7)

    return score


async def find_or_create_contractor(
    supabase,
    name: str,
    state: str | None = None,
    city: str | None = None,
    zip_code: str | None = None,
    address: str | None = None,
    ein: str | None = None,
    license_number: str | None = None,
    license_state: str | None = None,
    source: str = "unknown",
) -> str | None:
    """
    Find an existing contractor profile or create a new one.

    Matching strategy:
    1. Exact match on EIN (if available) -> immediate match
    2. Exact match on license number + state -> immediate match
    3. Fuzzy name match + location proximity -> match if score > 0.85

    Returns contractor UUID or None on error.
    """
    norm_name = normalize_name(name)
    if not norm_name or len(norm_name) < 2:
        return None

    # === Stage 1: Deterministic matching ===

    # Match by EIN
    if ein:
        result = supabase.table("contractors").select("id").eq("ein", ein).limit(1).execute()
        if result.data:
            logger.debug("entity_match_ein", ein=ein, contractor_id=result.data[0]["id"])
            return result.data[0]["id"]

    # Match by license number + state
    if license_number and license_state:
        result = supabase.table("contractor_licenses").select(
            "contractor_id"
        ).eq("license_number", license_number).eq("state", license_state).limit(1).execute()
        if result.data and result.data[0].get("contractor_id"):
            logger.debug("entity_match_license", license=license_number, state=license_state)
            return result.data[0]["contractor_id"]

    # === Stage 2: Fuzzy matching ===

    # Search by trigram similarity on normalized name within the same state
    query = supabase.table("contractors").select("id, name_normalized, address_city, address_state, address_zip")

    if state:
        query = query.eq("address_state", state.upper())

    # Use PostgreSQL trigram search for candidate retrieval
    # textSearch is approximate; we refine with our own scoring
    candidates = query.ilike("name_normalized", f"%{norm_name[:20]}%").limit(50).execute()

    best_match_id = None
    best_score = 0.0

    for candidate in (candidates.data or []):
        n_score = name_similarity(norm_name, candidate["name_normalized"])
        l_score = location_match(
            state, candidate.get("address_state"),
            city, candidate.get("address_city"),
            zip_code, candidate.get("address_zip"),
        )

        # Weighted composite: 60% name, 40% location
        composite = (n_score * 0.6) + (l_score * 0.4)

        if composite > best_score:
            best_score = composite
            best_match_id = candidate["id"]

    # High confidence match
    if best_score >= 0.85 and best_match_id:
        logger.debug("entity_match_fuzzy", name=name, score=best_score, contractor_id=best_match_id)

        # Update the matched contractor's data sources
        existing = supabase.table("contractors").select("data_sources").eq("id", best_match_id).single().execute()
        current_sources = existing.data.get("data_sources", []) if existing.data else []
        if source not in current_sources:
            supabase.table("contractors").update({
                "data_sources": current_sources + [source]
            }).eq("id", best_match_id).execute()

        return best_match_id

    # === No match found: Create new contractor ===
    dba_names = extract_dba_names(name)

    new_contractor = {
        "name": name.strip(),
        "name_normalized": norm_name,
        "dba_names": dba_names if dba_names else None,
        "ein": ein,
        "address_street": address,
        "address_city": city.strip().title() if city else None,
        "address_state": state.upper().strip() if state else None,
        "address_zip": zip_code[:5].strip() if zip_code else None,
        "data_sources": [source],
    }

    try:
        result = supabase.table("contractors").insert(new_contractor).execute()
        if result.data:
            contractor_id = result.data[0]["id"]
            logger.info("entity_created", name=name, contractor_id=contractor_id, source=source)
            return contractor_id
    except Exception as e:
        logger.error("entity_create_error", name=name, error=str(e))

    return None
