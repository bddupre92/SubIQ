-- SubIQ Database Schema v1.0
-- Designed for Supabase PostgreSQL (free tier)
-- Run this in the Supabase SQL Editor

-- =============================================================================
-- EXTENSIONS
-- =============================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";  -- Fuzzy text search for entity resolution

-- =============================================================================
-- CORE: Contractors (the central entity)
-- =============================================================================
CREATE TABLE contractors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),

    -- Identity
    name TEXT NOT NULL,
    name_normalized TEXT NOT NULL,  -- lowercase, stripped of LLC/Inc/etc for matching
    dba_names TEXT[],               -- "doing business as" aliases
    ein TEXT,                       -- Employer Identification Number (for matching)
    duns_number TEXT,               -- D&B identifier

    -- Location
    address_street TEXT,
    address_city TEXT,
    address_state TEXT,
    address_zip TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,

    -- Contact
    phone TEXT,
    email TEXT,
    website TEXT,

    -- Classification
    primary_trade TEXT,             -- e.g., "Electrical", "Plumbing", "HVAC"
    trade_codes TEXT[],             -- SIC/NAICS codes
    license_classifications TEXT[], -- state-specific classifications

    -- SubIQ Score (cached, recalculated periodically)
    subiq_score INTEGER,            -- 0-100 composite score
    subiq_confidence TEXT,          -- 'high', 'medium', 'low' based on data coverage
    score_breakdown JSONB,          -- {"safety": 85, "financial": 72, ...}
    score_updated_at TIMESTAMPTZ,

    -- Metadata
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    data_sources TEXT[],            -- which sources contributed to this profile
    merge_candidates UUID[],       -- potential duplicate contractor IDs
    is_verified BOOLEAN DEFAULT FALSE
);

-- Indexes for fast lookup
CREATE INDEX idx_contractors_name_trgm ON contractors USING gin (name_normalized gin_trgm_ops);
CREATE INDEX idx_contractors_state ON contractors (address_state);
CREATE INDEX idx_contractors_trade ON contractors (primary_trade);
CREATE INDEX idx_contractors_score ON contractors (subiq_score DESC NULLS LAST);
CREATE INDEX idx_contractors_ein ON contractors (ein) WHERE ein IS NOT NULL;
CREATE INDEX idx_contractors_zip ON contractors (address_zip);

-- =============================================================================
-- OSHA: Safety inspection data
-- =============================================================================
CREATE TABLE osha_inspections (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    contractor_id UUID REFERENCES contractors(id) ON DELETE SET NULL,

    -- OSHA fields
    activity_nr BIGINT UNIQUE NOT NULL,  -- OSHA's inspection ID
    reporting_id TEXT,
    estab_name TEXT NOT NULL,            -- establishment name from OSHA
    site_address TEXT,
    site_city TEXT,
    site_state TEXT,
    site_zip TEXT,

    -- Inspection details
    open_date DATE,
    close_case_date DATE,
    case_type TEXT,          -- 'Complaint', 'Referral', 'Planned', 'Fat/Cat'
    insp_type TEXT,          -- 'Fatality', 'Complaint', 'Referral', 'Planned'
    insp_scope TEXT,         -- 'Complete', 'Partial'

    -- Violation summary
    total_violations INTEGER DEFAULT 0,
    serious_violations INTEGER DEFAULT 0,
    willful_violations INTEGER DEFAULT 0,
    repeat_violations INTEGER DEFAULT 0,
    other_violations INTEGER DEFAULT 0,
    total_penalty NUMERIC(12, 2) DEFAULT 0,

    -- SIC/NAICS
    sic_code TEXT,
    naics_code TEXT,

    -- Raw data
    raw_data JSONB,

    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_osha_contractor ON osha_inspections (contractor_id);
CREATE INDEX idx_osha_state ON osha_inspections (site_state);
CREATE INDEX idx_osha_date ON osha_inspections (open_date DESC);
CREATE INDEX idx_osha_activity ON osha_inspections (activity_nr);

-- =============================================================================
-- LICENSES: State contractor license data
-- =============================================================================
CREATE TABLE contractor_licenses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    contractor_id UUID REFERENCES contractors(id) ON DELETE SET NULL,

    -- License info
    state TEXT NOT NULL,
    license_number TEXT NOT NULL,
    license_type TEXT,
    classification TEXT,
    status TEXT,               -- 'Active', 'Expired', 'Suspended', 'Revoked'

    -- Dates
    issue_date DATE,
    expiration_date DATE,

    -- Business info from license
    business_name TEXT,
    business_address TEXT,
    qualifier_name TEXT,       -- RME/RMO name

    -- Disciplinary
    has_disciplinary_action BOOLEAN DEFAULT FALSE,
    disciplinary_details TEXT,

    raw_data JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(state, license_number)
);

CREATE INDEX idx_licenses_contractor ON contractor_licenses (contractor_id);
CREATE INDEX idx_licenses_state ON contractor_licenses (state);
CREATE INDEX idx_licenses_status ON contractor_licenses (status);

-- =============================================================================
-- REVIEWS: Google/BBB review data
-- =============================================================================
CREATE TABLE reviews (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    contractor_id UUID REFERENCES contractors(id) ON DELETE SET NULL,

    source TEXT NOT NULL,       -- 'google', 'bbb'
    source_id TEXT,             -- external ID from the source

    -- Rating
    rating NUMERIC(2, 1),      -- 1.0 - 5.0
    review_text TEXT,
    reviewer_name TEXT,
    review_date DATE,

    -- Sentiment (computed)
    sentiment_score NUMERIC(4, 3),  -- -1.0 to 1.0
    sentiment_label TEXT,            -- 'positive', 'neutral', 'negative'

    -- BBB specific
    bbb_rating TEXT,           -- 'A+' through 'F'
    bbb_accredited BOOLEAN,
    complaint_count INTEGER,

    raw_data JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(source, source_id)
);

CREATE INDEX idx_reviews_contractor ON reviews (contractor_id);
CREATE INDEX idx_reviews_source ON reviews (source);

-- =============================================================================
-- LIENS: Mechanic's lien and court records
-- =============================================================================
CREATE TABLE liens (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    contractor_id UUID REFERENCES contractors(id) ON DELETE SET NULL,

    -- Lien details
    lien_type TEXT,             -- 'mechanics_lien', 'judgment', 'tax_lien'
    filing_date DATE,
    release_date DATE,          -- NULL if still active
    amount NUMERIC(14, 2),
    status TEXT,                -- 'active', 'released', 'disputed'

    -- Filing info
    county TEXT,
    state TEXT,
    recording_number TEXT,
    court_case_number TEXT,

    -- Parties
    claimant_name TEXT,
    property_address TEXT,

    raw_data JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_liens_contractor ON liens (contractor_id);
CREATE INDEX idx_liens_status ON liens (status);
CREATE INDEX idx_liens_date ON liens (filing_date DESC);

-- =============================================================================
-- PERMITS: Building permit data
-- =============================================================================
CREATE TABLE permits (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    contractor_id UUID REFERENCES contractors(id) ON DELETE SET NULL,

    -- Permit info
    permit_number TEXT,
    jurisdiction TEXT,          -- city/county name
    state TEXT,
    permit_type TEXT,           -- 'building', 'electrical', 'plumbing', 'mechanical'
    work_type TEXT,             -- 'new_construction', 'renovation', 'repair'

    -- Dates
    application_date DATE,
    issue_date DATE,
    completion_date DATE,

    -- Project details
    project_address TEXT,
    project_description TEXT,
    estimated_value NUMERIC(14, 2),

    -- Contractor info from permit
    contractor_name_on_permit TEXT,
    contractor_license_on_permit TEXT,

    raw_data JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_permits_contractor ON permits (contractor_id);
CREATE INDEX idx_permits_state ON permits (state);
CREATE INDEX idx_permits_date ON permits (issue_date DESC);

-- =============================================================================
-- FEDERAL_CONTRACTS: SAM.gov / USAspending data
-- =============================================================================
CREATE TABLE federal_contracts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    contractor_id UUID REFERENCES contractors(id) ON DELETE SET NULL,

    -- Contract info
    contract_number TEXT,
    agency TEXT,
    sub_agency TEXT,

    -- Financial
    total_value NUMERIC(14, 2),
    base_value NUMERIC(14, 2),

    -- Dates
    start_date DATE,
    end_date DATE,

    -- Details
    description TEXT,
    naics_code TEXT,
    place_of_performance_state TEXT,

    -- Vendor info from contract
    vendor_name TEXT,
    vendor_duns TEXT,

    raw_data JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW(),

    UNIQUE(contract_number)
);

CREATE INDEX idx_fedcontracts_contractor ON federal_contracts (contractor_id);

-- =============================================================================
-- GC_RATINGS: Ratings from general contractors (the proprietary data flywheel)
-- =============================================================================
CREATE TABLE gc_ratings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    contractor_id UUID REFERENCES contractors(id) ON DELETE CASCADE,
    rated_by_user_id UUID NOT NULL,  -- the GC user who submitted the rating

    -- Project context
    project_name TEXT,
    project_type TEXT,         -- 'commercial', 'residential', 'industrial', 'infrastructure'
    project_value_range TEXT,  -- '<500K', '500K-2M', '2M-10M', '10M+'
    project_state TEXT,
    completion_date DATE,

    -- Ratings (1-5 scale)
    quality_rating INTEGER CHECK (quality_rating BETWEEN 1 AND 5),
    timeliness_rating INTEGER CHECK (timeliness_rating BETWEEN 1 AND 5),
    communication_rating INTEGER CHECK (communication_rating BETWEEN 1 AND 5),
    safety_rating INTEGER CHECK (safety_rating BETWEEN 1 AND 5),
    overall_rating INTEGER CHECK (overall_rating BETWEEN 1 AND 5),
    would_rehire BOOLEAN,

    -- Open-ended
    comments TEXT,

    -- Change order info
    change_order_count INTEGER,
    change_order_pct_of_contract NUMERIC(5, 2),  -- as percentage

    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_gcratings_contractor ON gc_ratings (contractor_id);
CREATE INDEX idx_gcratings_user ON gc_ratings (rated_by_user_id);

-- =============================================================================
-- PIPELINE RUNS: Track data pipeline execution
-- =============================================================================
CREATE TABLE pipeline_runs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pipeline_name TEXT NOT NULL,    -- 'osha_ingest', 'ca_licenses', 'scoring', etc.
    status TEXT NOT NULL,           -- 'running', 'completed', 'failed'
    started_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    records_processed INTEGER DEFAULT 0,
    records_created INTEGER DEFAULT 0,
    records_updated INTEGER DEFAULT 0,
    records_failed INTEGER DEFAULT 0,
    error_message TEXT,
    metadata JSONB
);

CREATE INDEX idx_pipeline_runs_name ON pipeline_runs (pipeline_name, started_at DESC);

-- =============================================================================
-- USERS: App users (GCs who sign up)
-- =============================================================================
-- Note: Supabase Auth handles authentication. This table extends the profile.
CREATE TABLE user_profiles (
    id UUID PRIMARY KEY,  -- matches Supabase auth.users.id
    company_name TEXT,
    company_type TEXT,     -- 'gc', 'owner', 'consultant'
    state TEXT,
    plan TEXT DEFAULT 'free',  -- 'free', 'pro', 'enterprise'
    lookups_this_month INTEGER DEFAULT 0,
    lookup_reset_date DATE DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================================================
-- SEARCH LOGS: Track what users search for (product analytics)
-- =============================================================================
CREATE TABLE search_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID,
    query TEXT,
    results_count INTEGER,
    contractor_clicked UUID,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_search_logs_user ON search_logs (user_id, created_at DESC);

-- =============================================================================
-- ROW LEVEL SECURITY (Supabase best practice)
-- =============================================================================
ALTER TABLE contractors ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE gc_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE search_logs ENABLE ROW LEVEL SECURITY;

-- Public read access to contractors (the core product)
CREATE POLICY "contractors_public_read" ON contractors
    FOR SELECT USING (true);

-- Users can read their own profile
CREATE POLICY "users_read_own" ON user_profiles
    FOR SELECT USING (auth.uid() = id);

CREATE POLICY "users_update_own" ON user_profiles
    FOR UPDATE USING (auth.uid() = id);

-- Users can create ratings
CREATE POLICY "ratings_insert_own" ON gc_ratings
    FOR INSERT WITH CHECK (auth.uid() = rated_by_user_id);

-- Users can read all ratings (anonymized in the API layer)
CREATE POLICY "ratings_public_read" ON gc_ratings
    FOR SELECT USING (true);

-- Users can read their own search logs
CREATE POLICY "search_logs_own" ON search_logs
    FOR ALL USING (auth.uid() = user_id);

-- =============================================================================
-- FUNCTIONS
-- =============================================================================

-- Auto-update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER contractors_updated_at
    BEFORE UPDATE ON contractors
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER user_profiles_updated_at
    BEFORE UPDATE ON user_profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER licenses_updated_at
    BEFORE UPDATE ON contractor_licenses
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Normalize contractor name for matching
CREATE OR REPLACE FUNCTION normalize_contractor_name(name TEXT)
RETURNS TEXT AS $$
BEGIN
    RETURN lower(
        regexp_replace(
            regexp_replace(
                regexp_replace(name, '\s+(LLC|Inc|Corp|Co|Ltd|LP|LLP|PC|PLLC|DBA)\.?\s*$', '', 'gi'),
                '[^a-zA-Z0-9\s]', '', 'g'
            ),
            '\s+', ' ', 'g'
        )
    );
END;
$$ LANGUAGE plpgsql IMMUTABLE;
