"""SubIQ Configuration - loads from .env"""
from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    # Supabase
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_key: str = ""
    database_url: str = ""

    # Google Places
    google_places_api_key: str = ""

    # OSHA (free, no key)
    osha_api_base: str = "https://enforcedata.dol.gov/api/osha_inspection"

    # App
    app_env: str = "development"
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    frontend_url: str = "http://localhost:3000"

    # Auth
    jwt_secret: str = ""

    # Optional paid sources
    shovels_api_key: Optional[str] = None
    dnb_api_key: Optional[str] = None

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


settings = Settings()
