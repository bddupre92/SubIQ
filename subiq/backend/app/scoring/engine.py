"""
SubIQ Scoring Engine v1.0 (Rule-Based)

Computes a 0-100 composite score for subcontractors using public data signals.
This is the Phase A scoring model — no ML required, ships in Week 3.

The score is designed to be:
- Directionally correct (high-risk subs score low)
- Transparent (every component is explainable)
- Conservative (when data is missing, score reflects uncertainty)
"""
from datetime import date, timedelta
from typing import Any
import structlog

logger = structlog.get_logger()

# ============================================================================
# WEIGHTS (sum to 1.0)
# ============================================================================
WEIGHTS = {
    "safety": 0.25,
    "longevity": 0.15,
    "license": 0.15,
    "reviews": 0.15,
    "legal": 0.15,
    "volume": 0.15,
}

# ============================================================================
# INDIVIDUAL SIGNAL SCORERS (each returns 0-100)
# ============================================================================

def score_safety(inspections: list[dict]) -> dict:
    """
    Score based on OSHA inspection history.

    Logic:
    - Start at 100
    - Each violation in last 3 years: -15 (serious), -25 (willful), -20 (repeat), -5 (other)
    - Violations older than 3 years: half penalty
    - No inspections at all: 70 (neutral, not enough data to judge)
    """
    if not inspections:
        return {"score": 70, "detail": "No OSHA inspections on record", "data_quality": "low"}

    score = 100.0
    three_years_ago = date.today() - timedelta(days=3 * 365)
    total_violations = 0
    recent_violations = 0

    for insp in inspections:
        open_date = None
        if insp.get("open_date"):
            try:
                open_date = date.fromisoformat(str(insp["open_date"])[:10])
            except (ValueError, TypeError):
                pass

        is_recent = open_date and open_date >= three_years_ago
        multiplier = 1.0 if is_recent else 0.5

        serious = int(insp.get("serious_violations", 0) or 0)
        willful = int(insp.get("willful_violations", 0) or 0)
        repeat = int(insp.get("repeat_violations", 0) or 0)
        other = int(insp.get("other_violations", 0) or 0)

        score -= serious * 15 * multiplier
        score -= willful * 25 * multiplier
        score -= repeat * 20 * multiplier
        score -= other * 5 * multiplier

        total_violations += serious + willful + repeat + other
        if is_recent:
            recent_violations += serious + willful + repeat + other

    # Bonus: inspections with zero violations are a positive signal
    clean_inspections = sum(
        1 for i in inspections
        if (int(i.get("serious_violations", 0) or 0)
            + int(i.get("willful_violations", 0) or 0)
            + int(i.get("repeat_violations", 0) or 0)
            + int(i.get("other_violations", 0) or 0)) == 0
    )
    score += clean_inspections * 3  # Small bonus for clean record

    final_score = max(0, min(100, round(score)))

    detail = f"{total_violations} total violations ({recent_violations} in last 3 years) across {len(inspections)} inspections"
    data_quality = "high" if len(inspections) >= 3 else "medium" if len(inspections) >= 1 else "low"

    return {"score": final_score, "detail": detail, "data_quality": data_quality}


def score_longevity(licenses: list[dict]) -> dict:
    """
    Score based on how long the contractor has been licensed.

    Logic:
    - 10+ years: 100
    - 5-10 years: 80
    - 2-5 years: 60
    - 1-2 years: 40
    - <1 year: 25
    - No license data: 50
    """
    if not licenses:
        return {"score": 50, "detail": "No license data available", "data_quality": "low"}

    # Find the oldest active license
    oldest_date = None
    for lic in licenses:
        issue_date = lic.get("issue_date")
        if issue_date:
            try:
                d = date.fromisoformat(str(issue_date)[:10])
                if oldest_date is None or d < oldest_date:
                    oldest_date = d
            except (ValueError, TypeError):
                continue

    if not oldest_date:
        return {"score": 50, "detail": "License dates unavailable", "data_quality": "low"}

    years = (date.today() - oldest_date).days / 365.25

    if years >= 10:
        score = 100
    elif years >= 5:
        score = 80
    elif years >= 2:
        score = 60
    elif years >= 1:
        score = 40
    else:
        score = 25

    detail = f"Licensed for {years:.1f} years (since {oldest_date.isoformat()})"
    return {"score": score, "detail": detail, "data_quality": "high"}


def score_license_status(licenses: list[dict]) -> dict:
    """
    Score based on license status and disciplinary history.

    Logic:
    - All active, no disciplinary: 100
    - Active with expired secondary: 85
    - Any suspended: 30
    - Any revoked: 10
    - Has disciplinary action: -20 from base
    - No license data: 40 (concerning)
    """
    if not licenses:
        return {"score": 40, "detail": "No license records found", "data_quality": "low"}

    has_active = False
    has_expired = False
    has_suspended = False
    has_revoked = False
    has_disciplinary = False

    for lic in licenses:
        status = (lic.get("status") or "").lower()
        if "active" in status or "current" in status:
            has_active = True
        elif "expired" in status:
            has_expired = True
        elif "suspended" in status:
            has_suspended = True
        elif "revoked" in status or "cancelled" in status:
            has_revoked = True

        if lic.get("has_disciplinary_action"):
            has_disciplinary = True

    if has_revoked:
        score = 10
        detail = "License revoked or cancelled"
    elif has_suspended:
        score = 30
        detail = "License currently suspended"
    elif has_active and not has_expired:
        score = 100
        detail = "All licenses active and in good standing"
    elif has_active and has_expired:
        score = 85
        detail = "Primary license active; some expired licenses on record"
    elif has_expired and not has_active:
        score = 35
        detail = "No active licenses found (all expired)"
    else:
        score = 50
        detail = "License status unclear"

    if has_disciplinary:
        score = max(0, score - 20)
        detail += "; disciplinary action on record"

    return {"score": score, "detail": detail, "data_quality": "high"}


def score_reviews(reviews_data: list[dict], bbb_data: dict | None = None) -> dict:
    """
    Score based on Google Reviews and BBB data.

    Logic:
    - Google rating * 20 (so 4.5 stars = 90)
    - Weighted by review count (more reviews = more reliable)
    - BBB rating adds/subtracts: A+ = +5, A = +3, B = 0, C = -5, D = -10, F = -20
    - No reviews: 60 (neutral)
    """
    if not reviews_data and not bbb_data:
        return {"score": 60, "detail": "No review data available", "data_quality": "low"}

    google_score = None
    review_count = 0

    # Aggregate Google reviews
    google_reviews = [r for r in reviews_data if r.get("source") == "google"]
    if google_reviews:
        avg_rating = sum(float(r.get("rating", 0) or 0) for r in google_reviews) / len(google_reviews)
        review_count = len(google_reviews)
        google_score = avg_rating * 20  # Convert 1-5 to 0-100

        # Confidence adjustment: few reviews = regress toward mean
        if review_count < 5:
            google_score = (google_score * 0.6) + (70 * 0.4)  # Regress toward 70
        elif review_count < 10:
            google_score = (google_score * 0.8) + (70 * 0.2)

    # BBB adjustment
    bbb_adj = 0
    bbb_rating_str = ""
    if bbb_data:
        bbb_map = {"A+": 5, "A": 3, "A-": 2, "B+": 1, "B": 0, "B-": -2, "C+": -3, "C": -5, "C-": -7, "D+": -8, "D": -10, "D-": -12, "F": -20}
        bbb_rating_str = str(bbb_data.get("bbb_rating", ""))
        bbb_adj = bbb_map.get(bbb_rating_str, 0)

    base_score = google_score if google_score is not None else 60
    final_score = max(0, min(100, round(base_score + bbb_adj)))

    parts = []
    if google_score is not None:
        parts.append(f"Google: {sum(float(r.get('rating', 0) or 0) for r in google_reviews) / max(len(google_reviews), 1):.1f}/5 ({review_count} reviews)")
    if bbb_rating_str:
        parts.append(f"BBB: {bbb_rating_str}")
    detail = "; ".join(parts) if parts else "Limited review data"

    data_quality = "high" if review_count >= 10 else "medium" if review_count >= 3 else "low"

    return {"score": final_score, "detail": detail, "data_quality": data_quality}


def score_legal(liens: list[dict]) -> dict:
    """
    Score based on mechanic's liens, judgments, and legal records.

    Logic:
    - Start at 100
    - Each active lien: -20
    - Each resolved lien (last 3 years): -5
    - Each judgment: -25
    - No lien data: 75 (assume okay, data coverage is imperfect)
    """
    if not liens:
        return {"score": 75, "detail": "No lien or legal records found", "data_quality": "low"}

    score = 100.0
    active_liens = 0
    resolved_liens = 0
    total_lien_amount = 0.0
    three_years_ago = date.today() - timedelta(days=3 * 365)

    for lien in liens:
        status = (lien.get("status") or "").lower()
        amount = float(lien.get("amount", 0) or 0)
        total_lien_amount += amount

        if status == "active" or not lien.get("release_date"):
            active_liens += 1
            score -= 20
        else:
            # Check if resolved lien is recent
            release_date = None
            try:
                release_date = date.fromisoformat(str(lien["release_date"])[:10])
            except (ValueError, TypeError):
                pass

            if release_date and release_date >= three_years_ago:
                resolved_liens += 1
                score -= 5

        # Judgments are more serious
        if lien.get("lien_type") == "judgment":
            score -= 5  # Additional penalty on top of lien penalty

    final_score = max(0, min(100, round(score)))
    detail = f"{active_liens} active liens, {resolved_liens} resolved (3yr); total amount: ${total_lien_amount:,.0f}"
    data_quality = "medium"  # Lien data is always incomplete

    return {"score": final_score, "detail": detail, "data_quality": data_quality}


def score_volume(permits: list[dict], federal_contracts: list[dict]) -> dict:
    """
    Score based on project volume (permits + federal contracts).
    A proxy for an active, healthy business.

    Logic:
    - Count permits in last 2 years
    - 50+ permits: 100 (very active)
    - 20-50: 85
    - 10-20: 70
    - 5-10: 55
    - 1-5: 40
    - 0 permits: 30 (concerning)
    - Federal contracts add bonus
    """
    two_years_ago = date.today() - timedelta(days=2 * 365)

    recent_permits = 0
    for permit in permits:
        issue_date = permit.get("issue_date")
        if issue_date:
            try:
                d = date.fromisoformat(str(issue_date)[:10])
                if d >= two_years_ago:
                    recent_permits += 1
            except (ValueError, TypeError):
                continue

    if recent_permits >= 50:
        score = 100
    elif recent_permits >= 20:
        score = 85
    elif recent_permits >= 10:
        score = 70
    elif recent_permits >= 5:
        score = 55
    elif recent_permits >= 1:
        score = 40
    else:
        score = 30

    # Federal contract bonus
    recent_fed = 0
    fed_value = 0.0
    for contract in federal_contracts:
        start_date = contract.get("start_date")
        if start_date:
            try:
                d = date.fromisoformat(str(start_date)[:10])
                if d >= two_years_ago:
                    recent_fed += 1
                    fed_value += float(contract.get("total_value", 0) or 0)
            except (ValueError, TypeError):
                continue

    if recent_fed > 0:
        score = min(100, score + 10)  # Federal work is a quality signal

    parts = [f"{recent_permits} permits (2yr)"]
    if recent_fed:
        parts.append(f"{recent_fed} federal contracts (${fed_value:,.0f})")
    detail = "; ".join(parts)

    data_quality = "high" if recent_permits >= 5 else "medium" if recent_permits >= 1 else "low"

    return {"score": score, "detail": detail, "data_quality": data_quality}


# ============================================================================
# COMPOSITE SCORE
# ============================================================================

def compute_subiq_score(
    inspections: list[dict] | None = None,
    licenses: list[dict] | None = None,
    reviews: list[dict] | None = None,
    bbb_data: dict | None = None,
    liens: list[dict] | None = None,
    permits: list[dict] | None = None,
    federal_contracts: list[dict] | None = None,
    gc_ratings: list[dict] | None = None,
) -> dict:
    """
    Compute the composite SubIQ score for a contractor.

    Returns:
        {
            "score": 0-100,
            "confidence": "high" | "medium" | "low",
            "breakdown": {
                "safety": {"score": X, "weight": 0.25, "detail": "...", "data_quality": "..."},
                ...
            },
            "data_sources_used": ["osha", "licenses", ...],
            "score_type": "public_data" | "verified_performance"
        }
    """
    # Compute individual signals
    breakdown = {
        "safety": score_safety(inspections or []),
        "longevity": score_longevity(licenses or []),
        "license": score_license_status(licenses or []),
        "reviews": score_reviews(reviews or [], bbb_data),
        "legal": score_legal(liens or []),
        "volume": score_volume(permits or [], federal_contracts or []),
    }

    # Add weights to breakdown
    for key in breakdown:
        breakdown[key]["weight"] = WEIGHTS[key]

    # Compute weighted composite
    weighted_sum = sum(
        breakdown[key]["score"] * WEIGHTS[key]
        for key in WEIGHTS
    )
    composite_score = round(weighted_sum)

    # Determine confidence based on data coverage
    quality_scores = {"high": 3, "medium": 2, "low": 1}
    avg_quality = sum(
        quality_scores.get(breakdown[k]["data_quality"], 1) for k in breakdown
    ) / len(breakdown)

    if avg_quality >= 2.5:
        confidence = "high"
    elif avg_quality >= 1.8:
        confidence = "medium"
    else:
        confidence = "low"

    # Track which sources contributed
    sources_used = []
    if inspections:
        sources_used.append("osha")
    if licenses:
        sources_used.append("licenses")
    if reviews:
        sources_used.append("reviews")
    if liens:
        sources_used.append("liens")
    if permits:
        sources_used.append("permits")
    if federal_contracts:
        sources_used.append("federal_contracts")

    # Determine score type
    score_type = "verified_performance" if gc_ratings else "public_data"

    return {
        "score": max(0, min(100, composite_score)),
        "confidence": confidence,
        "breakdown": breakdown,
        "data_sources_used": sources_used,
        "score_type": score_type,
    }


async def score_contractor(supabase, contractor_id: str) -> dict:
    """
    Score a specific contractor by pulling all their data and computing SubIQ.
    Updates the contractor record with the new score.
    """
    # Pull all data for this contractor
    inspections = supabase.table("osha_inspections").select("*").eq("contractor_id", contractor_id).execute()
    licenses = supabase.table("contractor_licenses").select("*").eq("contractor_id", contractor_id).execute()
    reviews = supabase.table("reviews").select("*").eq("contractor_id", contractor_id).execute()
    liens = supabase.table("liens").select("*").eq("contractor_id", contractor_id).execute()
    permits = supabase.table("permits").select("*").eq("contractor_id", contractor_id).execute()
    fed_contracts = supabase.table("federal_contracts").select("*").eq("contractor_id", contractor_id).execute()
    gc_ratings = supabase.table("gc_ratings").select("*").eq("contractor_id", contractor_id).execute()

    # Find BBB data if present
    bbb_reviews = [r for r in (reviews.data or []) if r.get("source") == "bbb"]
    bbb_data = bbb_reviews[0] if bbb_reviews else None

    # Compute score
    result = compute_subiq_score(
        inspections=inspections.data,
        licenses=licenses.data,
        reviews=reviews.data,
        bbb_data=bbb_data,
        liens=liens.data,
        permits=permits.data,
        federal_contracts=fed_contracts.data,
        gc_ratings=gc_ratings.data,
    )

    # Update contractor record
    from datetime import datetime
    supabase.table("contractors").update({
        "subiq_score": result["score"],
        "subiq_confidence": result["confidence"],
        "score_breakdown": result["breakdown"],
        "score_updated_at": datetime.utcnow().isoformat(),
    }).eq("id", contractor_id).execute()

    logger.info("contractor_scored", contractor_id=contractor_id, score=result["score"], confidence=result["confidence"])

    return result
