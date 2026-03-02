"""Database connection and Supabase client setup."""
from supabase import create_client, Client
from app.config import settings
import structlog

logger = structlog.get_logger()

_supabase_client: Client | None = None


def get_supabase() -> Client:
    """Get or create Supabase client (singleton)."""
    global _supabase_client
    if _supabase_client is None:
        _supabase_client = create_client(
            settings.supabase_url,
            settings.supabase_service_key  # Service key for backend operations
        )
        logger.info("supabase_connected", url=settings.supabase_url)
    return _supabase_client


def get_public_supabase() -> Client:
    """Get Supabase client with anon key (for RLS-respecting queries)."""
    return create_client(
        settings.supabase_url,
        settings.supabase_anon_key
    )
