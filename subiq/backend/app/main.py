"""
SubIQ API - FastAPI Application

The main entry point for the SubIQ backend.
Deployed to Railway free tier.
"""
from fastapi import FastAPI, Query, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
import structlog

from app.config import settings
from app.database import get_supabase
from app.scoring.engine import score_contractor, compute_subiq_score

logger = structlog.get_logger()

# ============================================================================
# APP SETUP
# ============================================================================

app = FastAPI(
    title="SubIQ API",
    description="Construction Subcontractor Performance Intelligence",
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS - allow frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        settings.frontend_url,
        "http://localhost:3000",
        "https://*.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ============================================================================
# RESPONSE MODELS
# ============================================================================

class ContractorSummary(BaseModel):
    id: str
    name: str
    primary_trade: Optional[str] = None
    address_city: Optional[str] = None
    address_state: Optional[str] = None
    subiq_score: Optional[int] = None
    subiq_confidence: Optional[str] = None


class ScoreBreakdown(BaseModel):
    score: int
    weight: float
    detail: str
    data_quality: str


class ContractorDetail(BaseModel):
    id: str
    name: str
    dba_names: Optional[list[str]] = None
    primary_trade: Optional[str] = None
    address_street: Optional[str] = None
    address_city: Optional[str] = None
    address_state: Optional[str] = None
    address_zip: Optional[str] = None
    phone: Optional[str] = None
    website: Optional[str] = None
    subiq_score: Optional[int] = None
    subiq_confidence: Optional[str] = None
    score_breakdown: Optional[dict] = None
    score_updated_at: Optional[str] = None
    data_sources: Optional[list[str]] = None
    is_verified: bool = False


class SearchResponse(BaseModel):
    results: list[ContractorSummary]
    total: int
    query: str


class PipelineResponse(BaseModel):
    status: str
    message: str
    stats: Optional[dict] = None


# ============================================================================
# ROUTES
# ============================================================================

@app.get("/")
async def root():
    return {
        "name": "SubIQ API",
        "version": "0.1.0",
        "status": "operational",
        "docs": "/docs",
    }


@app.get("/health")
async def health():
    """Health check for Railway/monitoring."""
    try:
        supabase = get_supabase()
        result = supabase.table("contractors").select("id", count="exact").limit(1).execute()
        return {
            "status": "healthy",
            "database": "connected",
            "contractors_count": result.count,
        }
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {str(e)}")


@app.get("/api/v1/search", response_model=SearchResponse)
async def search_contractors(
    q: str = Query(..., min_length=2, description="Search query (contractor name)"),
    state: Optional[str] = Query(None, description="Filter by state (e.g., 'CA')"),
    trade: Optional[str] = Query(None, description="Filter by trade (e.g., 'Electrical')"),
    min_score: Optional[int] = Query(None, ge=0, le=100, description="Minimum SubIQ score"),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
):
    """
    Search for subcontractors by name, with optional filters.
    Uses PostgreSQL trigram similarity for fuzzy matching.
    """
    supabase = get_supabase()

    query = supabase.table("contractors").select(
        "id, name, primary_trade, address_city, address_state, subiq_score, subiq_confidence",
        count="exact",
    ).ilike("name_normalized", f"%{q.lower()}%")

    if state:
        query = query.eq("address_state", state.upper())
    if trade:
        query = query.ilike("primary_trade", f"%{trade}%")
    if min_score is not None:
        query = query.gte("subiq_score", min_score)

    query = query.order("subiq_score", desc=True).range(offset, offset + limit - 1)

    result = query.execute()

    return SearchResponse(
        results=[ContractorSummary(**r) for r in (result.data or [])],
        total=result.count or 0,
        query=q,
    )


@app.get("/api/v1/contractors/{contractor_id}", response_model=ContractorDetail)
async def get_contractor(contractor_id: str):
    """Get detailed contractor profile with SubIQ score breakdown."""
    supabase = get_supabase()

    result = supabase.table("contractors").select("*").eq("id", contractor_id).single().execute()

    if not result.data:
        raise HTTPException(status_code=404, detail="Contractor not found")

    return ContractorDetail(**result.data)


@app.post("/api/v1/contractors/{contractor_id}/score")
async def rescore_contractor(contractor_id: str):
    """Recalculate SubIQ score for a specific contractor."""
    supabase = get_supabase()

    # Verify contractor exists
    existing = supabase.table("contractors").select("id").eq("id", contractor_id).single().execute()
    if not existing.data:
        raise HTTPException(status_code=404, detail="Contractor not found")

    result = await score_contractor(supabase, contractor_id)

    return {
        "contractor_id": contractor_id,
        "score": result["score"],
        "confidence": result["confidence"],
        "breakdown": result["breakdown"],
    }


@app.get("/api/v1/contractors/{contractor_id}/inspections")
async def get_contractor_inspections(contractor_id: str, limit: int = 50):
    """Get OSHA inspection history for a contractor."""
    supabase = get_supabase()

    result = supabase.table("osha_inspections").select(
        "activity_nr, estab_name, site_city, site_state, open_date, "
        "total_violations, serious_violations, willful_violations, total_penalty, case_type"
    ).eq("contractor_id", contractor_id).order("open_date", desc=True).limit(limit).execute()

    return {"contractor_id": contractor_id, "inspections": result.data or []}


@app.get("/api/v1/contractors/{contractor_id}/licenses")
async def get_contractor_licenses(contractor_id: str):
    """Get license data for a contractor."""
    supabase = get_supabase()

    result = supabase.table("contractor_licenses").select(
        "state, license_number, license_type, classification, status, issue_date, expiration_date"
    ).eq("contractor_id", contractor_id).execute()

    return {"contractor_id": contractor_id, "licenses": result.data or []}


@app.get("/api/v1/stats")
async def get_platform_stats():
    """Public stats about the platform (for landing page)."""
    supabase = get_supabase()

    contractors = supabase.table("contractors").select("id", count="exact").limit(0).execute()
    scored = supabase.table("contractors").select("id", count="exact").not_.is_("subiq_score", "null").limit(0).execute()
    inspections = supabase.table("osha_inspections").select("id", count="exact").limit(0).execute()

    return {
        "total_contractors": contractors.count or 0,
        "scored_contractors": scored.count or 0,
        "osha_inspections": inspections.count or 0,
        "states_covered": 20,  # Update as we expand
    }


# ============================================================================
# PIPELINE TRIGGERS (protected, for GitHub Actions / admin use)
# ============================================================================

@app.post("/api/v1/admin/pipelines/osha", response_model=PipelineResponse)
async def trigger_osha_pipeline(
    states: Optional[str] = Query(None, description="Comma-separated state codes"),
    start_date: Optional[str] = Query(None, description="Start date YYYY-MM-DD"),
):
    """Trigger OSHA data ingestion pipeline. Admin only."""
    # TODO: Add admin auth check
    from app.pipelines.osha import ingest_osha_data

    state_list = states.split(",") if states else None

    stats = await ingest_osha_data(
        states=state_list,
        start_date=start_date,
    )

    return PipelineResponse(
        status="completed",
        message=f"Processed {stats['processed']} records, created {stats['created']}, matched {stats['matched']}",
        stats=stats,
    )


# ============================================================================
# ENTRY POINT
# ============================================================================

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host=settings.api_host,
        port=settings.api_port,
        reload=settings.app_env == "development",
    )
