# SubIQ — Subcontractor Performance Intelligence

**The FICO score for construction subcontractors.**

SubIQ aggregates public data (OSHA inspections, state licenses, court records, permits, reviews) into a single 0-100 performance score for every construction subcontractor in the US.

## Architecture

```
subiq/
├── backend/           # Python FastAPI API server
│   └── app/
│       ├── main.py           # FastAPI routes
│       ├── config.py         # Environment config
│       ├── database.py       # Supabase client
│       ├── scoring/
│       │   └── engine.py     # SubIQ scoring engine (rule-based v1)
│       └── pipelines/
│           ├── osha.py               # OSHA data ingestion
│           └── entity_resolution.py  # Fuzzy contractor matching
├── frontend/          # Next.js 14 React frontend
│   └── src/
│       ├── app/
│       │   ├── page.tsx              # Landing page
│       │   ├── search/page.tsx       # Search results
│       │   └── contractor/[id]/      # Contractor detail
│       ├── components/
│       │   └── ScoreRing.tsx         # SVG score gauge
│       └── lib/
│           └── api.ts               # TypeScript API client
└── migrations/        # SQL schema for Supabase
    └── 001_initial_schema.sql
```

## Tech Stack (All Free Tier)

| Layer | Technology | Free Tier |
|-------|-----------|-----------|
| Database | Supabase PostgreSQL | 500MB, 50K rows |
| Backend | FastAPI on Railway | 500 hours/month |
| Frontend | Next.js on Vercel | 100GB bandwidth |
| Auth | Supabase Auth | 50K MAU |
| CRON | GitHub Actions | 2000 min/month |

## Setup Instructions

### 1. Create Supabase Project

1. Go to [supabase.com](https://supabase.com) and create a free account
2. Create a new project (choose a region close to you)
3. Once the project is ready, go to **SQL Editor**
4. Copy the contents of `migrations/001_initial_schema.sql` and run it
5. Go to **Settings → API** and note your:
   - Project URL (`SUPABASE_URL`)
   - `anon` public key (`SUPABASE_ANON_KEY`)
   - `service_role` secret key (`SUPABASE_SERVICE_KEY`)

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env` with your Supabase credentials:

```
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_KEY=eyJ...
APP_ENV=development
```

### 3. Start the Backend

```bash
cd backend

# Create virtual environment
python -m venv venv
source venv/bin/activate  # or `venv\Scripts\activate` on Windows

# Install dependencies
pip install -r requirements.txt

# Run the server
uvicorn app.main:app --reload --port 8000
```

The API will be available at `http://localhost:8000`. Visit `/docs` for the interactive Swagger UI.

### 4. Start the Frontend

```bash
cd frontend

# Install dependencies
npm install

# Set the API URL
echo "NEXT_PUBLIC_API_URL=http://localhost:8000" > .env.local

# Start dev server
npm run dev
```

The frontend will be available at `http://localhost:3000`.

### 5. Load Initial Data

Run the OSHA pipeline to populate your database:

```bash
# From the backend directory with venv activated
python -c "
import asyncio
from app.pipelines.osha import ingest_osha_data

async def main():
    stats = await ingest_osha_data(states=['CA', 'TX', 'FL'], max_records=500)
    print(f'Loaded {stats[\"processed\"]} records, created {stats[\"created\"]} contractors')

asyncio.run(main())
"
```

Or trigger via the API:

```bash
curl -X POST "http://localhost:8000/api/v1/admin/pipelines/osha?states=CA,TX,FL"
```

## SubIQ Score Components

| Signal | Weight | Source |
|--------|--------|--------|
| Safety Record | 25% | OSHA inspections, violations, penalties |
| Business Longevity | 15% | Earliest license/inspection date |
| License Status | 15% | State licensing board records |
| Reviews & Reputation | 15% | Google Places, BBB |
| Legal & Financial | 15% | Mechanics liens, court records |
| Project Volume | 15% | Building permits, federal contracts |

**Confidence levels:** High (4+ sources), Medium (2-3 sources), Low (1 source)

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/search?q=` | Search contractors by name |
| GET | `/api/v1/contractors/{id}` | Get contractor detail + score |
| POST | `/api/v1/contractors/{id}/score` | Recalculate score |
| GET | `/api/v1/contractors/{id}/inspections` | OSHA history |
| GET | `/api/v1/contractors/{id}/licenses` | License records |
| GET | `/api/v1/stats` | Platform statistics |
| GET | `/health` | Health check |

## Deployment

**Backend → Railway:**
```bash
# Install Railway CLI
npm i -g @railway/cli
railway login
railway init
railway up
```

**Frontend → Vercel:**
```bash
# Install Vercel CLI
npm i -g vercel
cd frontend
vercel
```

Set `NEXT_PUBLIC_API_URL` to your Railway URL in Vercel environment variables.

## Roadmap

- [ ] State license scrapers (CA CSLB, TX TDLR, FL DBPR)
- [ ] Google Places review integration
- [ ] BBB accreditation data
- [ ] Building permit ingestion
- [ ] GC rating submission system
- [ ] ML-based scoring (Random Forest → GNN)
- [ ] Procore App Marketplace integration
- [ ] Stripe subscription billing

## License

Proprietary. All rights reserved.
