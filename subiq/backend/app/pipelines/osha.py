"""
OSHA Inspection Data Pipeline

Pulls construction-related safety inspections from the DOL Enforcement API.
Free, no API key required. Rate limit: be respectful (1 req/sec).

API Docs: https://enforcedata.dol.gov/api/osha_inspection
"""
import httpx
import asyncio
from datetime import datetime, date
from typing import Any
import structlog
import re

from app.database import get_supabase
from app.pipelines.entity_resolution import normalize_name, find_or_create_contractor

logger = structlog.get_logger()

# Construction SIC codes (major group 15-17)
CONSTRUCTION_SIC_PREFIXES = ["15", "16", "17"]

# OSHA API base URL
OSHA_API_BASE = "https://enforcedata.dol.gov/api/osha_inspection"


async def fetch_osha_page(
    client: httpx.AsyncClient,
    offset: int = 0,
    limit: int = 200,
    state: str | None = None,
    start_date: str | None = None,
) -> list[dict]:
    """Fetch a page of OSHA inspection data."""
    params = {
        "limit": limit,
        "offset": offset,
        "sort": "-open_date",
    }

    # Build filter for construction SIC codes
    # SIC 15xx = General Building Contractors
    # SIC 16xx = Heavy Construction
    # SIC 17xx = Special Trade Contractors
    filters = []
    if state:
        filters.append(f"site_state eq '{state}'")
    if start_date:
        filters.append(f"open_date ge '{start_date}'")

    # Filter for construction industry
    sic_filter = " or ".join(
        [f"startswith(sic_code,'{p}')" for p in CONSTRUCTION_SIC_PREFIXES]
    )
    filters.append(f"({sic_filter})")

    if filters:
        params["$filter"] = " and ".join(filters)

    try:
        response = await client.get(OSHA_API_BASE, params=params, timeout=30.0)
        response.raise_for_status()
        data = response.json()
        return data if isinstance(data, list) else data.get("value", data.get("results", []))
    except httpx.HTTPStatusError as e:
        logger.error("osha_api_error", status=e.response.status_code, detail=str(e))
        return []
    except Exception as e:
        logger.error("osha_fetch_error", error=str(e))
        return []


def parse_osha_record(raw: dict) -> dict:
    """Parse raw OSHA API response into our schema."""
    def safe_int(val) -> int:
        try:
            return int(val) if val else 0
        except (ValueError, TypeError):
            return 0

    def safe_float(val) -> float:
        try:
            return float(val) if val else 0.0
        except (ValueError, TypeError):
            return 0.0

    def safe_date(val) -> str | None:
        if not val:
            return None
        # Handle various date formats
        for fmt in ["%Y-%m-%dT%H:%M:%S", "%Y-%m-%d", "%m/%d/%Y"]:
            try:
                return datetime.strptime(str(val)[:19], fmt).date().isoformat()
            except ValueError:
                continue
        return None

    return {
        "activity_nr": safe_int(raw.get("activity_nr")),
        "reporting_id": str(raw.get("reporting_id", "")),
        "estab_name": str(raw.get("estab_name", "")).strip(),
        "site_address": str(raw.get("site_address", "")).strip(),
        "site_city": str(raw.get("site_city", "")).strip(),
        "site_state": str(raw.get("site_state", "")).strip(),
        "site_zip": str(raw.get("site_zip", ""))[:5].strip(),
        "open_date": safe_date(raw.get("open_date")),
        "close_case_date": safe_date(raw.get("close_case_date")),
        "case_type": str(raw.get("case_type", "")).strip(),
        "insp_type": str(raw.get("insp_type", "")).strip(),
        "insp_scope": str(raw.get("insp_scope", "")).strip(),
        "total_violations": (
            safe_int(raw.get("total_serious_violations", 0))
            + safe_int(raw.get("total_other_violations", 0))
            + safe_int(raw.get("total_willful_violations", 0))
            + safe_int(raw.get("total_repeat_violations", 0))
        ),
        "serious_violations": safe_int(raw.get("total_serious_violations")),
        "willful_violations": safe_int(raw.get("total_willful_violations")),
        "repeat_violations": safe_int(raw.get("total_repeat_violations")),
        "other_violations": safe_int(raw.get("total_other_violations")),
        "total_penalty": safe_float(raw.get("total_current_penalty", 0)),
        "sic_code": str(raw.get("sic_code", "")).strip(),
        "naics_code": str(raw.get("naics_code", "")).strip(),
    }


async def ingest_osha_data(
    states: list[str] | None = None,
    start_date: str | None = None,
    max_records: int = 10000,
) -> dict:
    """
    Main entry point: Ingest OSHA construction inspection data.

    Args:
        states: List of state codes to pull (e.g., ['CA', 'TX']). None = all states.
        start_date: Only pull inspections after this date (YYYY-MM-DD).
        max_records: Safety limit on total records to process.

    Returns:
        Summary dict with counts.
    """
    supabase = get_supabase()

    # Log pipeline start
    run = supabase.table("pipeline_runs").insert({
        "pipeline_name": "osha_ingest",
        "status": "running",
        "metadata": {"states": states, "start_date": start_date},
    }).execute()
    run_id = run.data[0]["id"] if run.data else None

    target_states = states or [
        "CA", "TX", "FL", "NY", "IL", "PA", "OH", "GA", "NC", "MI",
        "NJ", "VA", "WA", "AZ", "MA", "CO", "TN", "IN", "MO", "MD",
    ]

    stats = {"processed": 0, "created": 0, "updated": 0, "failed": 0, "matched": 0}

    async with httpx.AsyncClient() as client:
        for state in target_states:
            logger.info("osha_ingesting_state", state=state)
            offset = 0

            while offset < max_records:
                records = await fetch_osha_page(
                    client, offset=offset, limit=200,
                    state=state, start_date=start_date,
                )

                if not records:
                    break

                for raw in records:
                    stats["processed"] += 1
                    try:
                        parsed = parse_osha_record(raw)

                        if not parsed["activity_nr"] or not parsed["estab_name"]:
                            stats["failed"] += 1
                            continue

                        # Upsert inspection record
                        result = supabase.table("osha_inspections").upsert(
                            {**parsed, "raw_data": raw},
                            on_conflict="activity_nr",
                        ).execute()

                        if result.data:
                            stats["created"] += 1

                        # Try to match to a contractor
                        contractor_id = await find_or_create_contractor(
                            supabase=supabase,
                            name=parsed["estab_name"],
                            state=parsed["site_state"],
                            city=parsed["site_city"],
                            zip_code=parsed["site_zip"],
                            address=parsed["site_address"],
                            source="osha",
                        )

                        if contractor_id:
                            supabase.table("osha_inspections").update(
                                {"contractor_id": contractor_id}
                            ).eq("activity_nr", parsed["activity_nr"]).execute()
                            stats["matched"] += 1

                    except Exception as e:
                        stats["failed"] += 1
                        logger.error("osha_record_error", error=str(e), activity_nr=raw.get("activity_nr"))

                offset += len(records)

                # Respectful rate limiting
                await asyncio.sleep(0.5)

            logger.info("osha_state_complete", state=state, processed=stats["processed"])

    # Update pipeline run
    if run_id:
        supabase.table("pipeline_runs").update({
            "status": "completed",
            "completed_at": datetime.utcnow().isoformat(),
            "records_processed": stats["processed"],
            "records_created": stats["created"],
            "records_updated": stats["updated"],
            "records_failed": stats["failed"],
            "metadata": {**stats, "states": target_states},
        }).eq("id", run_id).execute()

    logger.info("osha_ingest_complete", **stats)
    return stats
