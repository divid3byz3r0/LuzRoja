# Model Ads Platform

A classifieds platform where models can self-register, publish free or premium ads,
upload photos and short videos, and interact with guest users through comments.
Premium ads receive better ranking and can run for 7, 15, or 30 days.

## Tech Stack

| Layer          | Technology                                   |
|----------------|----------------------------------------------|
| Frontend       | Angular + Angular Universal (SSR)            |
| Backend        | Python + Flask + Flask-Smorest (REST API)    |
| Database       | PostgreSQL                                   |
| Auth           | Firebase Auth (Google/Gmail + social login)  |
| Payments       | None for MVP (manual premium grants)         |
| Media          | Bunny.net (images + video CDN)               |
| Hosting        | Private VPS (Docker, self-contained)         |

## Features

### Public
- Browse and filter model listings (physical characteristics, services)
- View model profiles with up to 12 photos and 2 short videos (max 30s each)
- Comment on listings as a guest (rate-limited, moderated)
- Premium ads ranked above free ads

### Model Dashboard
- Self-registration and login via Firebase Auth (Google/Gmail/social)
- Create and edit ads (physical characteristics, services, media)
- Publish free ads
- Request premium upgrade via private communication with admin (off-platform proof)
- Respond to comments
- View ad status and expiration

### Admin
- Moderate listings, media, and comments
- Manage users
- Grant premium manually (7 / 15 / 30 days) with audit record

## Project Structure

```
/model-ads-platform
  /frontend          # Angular + Angular Universal (SSR) app
    /src
      /app
        /public      # SSR/public pages (listings, profiles)
        /dashboard   # Authenticated model area
        /admin       # Admin area
        /core        # Services, guards, interceptors
        /shared      # Reusable components, pipes
    Dockerfile
  /backend           # Flask API
    /app
      /ads           # Ads domain (CRUD, ranking)
      /auth          # Firebase token verification, guards/decorators
      /comments      # Comments domain
      /media         # Bunny.net upload signatures
      /models        # Model profiles
      /admin         # Admin actions (premium grants, moderation)
      /scheduler     # Expiry/demotion jobs
    /migrations      # Alembic migrations
    /tests
    Dockerfile
  /infra
    docker-compose.yml       # Local development
    docker-compose.prod.yml  # VPS production stack
    caddy/                   # Reverse proxy / TLS config
  README.md
  AGENTS.md
```

## Prerequisites

- Docker + Docker Compose
- Node.js 20+ (for local frontend development)
- Python 3.12+ (for local backend development)
- PostgreSQL 15+ (or use Docker)
- Firebase project (Auth enabled: Google/social providers)
- Bunny.net account (storage zone + pull zone) when enabling media uploads

## Getting Started

### 1. Clone and install

```bash
git clone <repo-url> model-ads-platform
cd model-ads-platform
```

Local (optional, outside Docker):

```bash
cd backend && python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
cd ../frontend && npm install
```

### 2. Environment variables

Create `backend/.env` (from `backend/.env.example`):

```env
DATABASE_URL=postgresql+psycopg://user:pass@localhost:5432/model_ads
FLASK_ENV=development
SECRET_KEY=change-me
FIREBASE_PROJECT_ID=your-firebase-project-id
FIREBASE_CREDENTIALS_FILE=/run/secrets/firebase-service-account.json
BUNNY_STORAGE_ZONE=your-zone
BUNNY_API_KEY=your-key
BUNNY_PULL_ZONE_URL=https://your-pull-zone.b-cdn.net
FRONTEND_URL=http://localhost:4200
CORS_ORIGINS=http://localhost:4200
```

Create frontend environment config (`frontend/src/environments/environment.ts`):

```ts
export const environment = {
  production: false,
  apiUrl: 'http://localhost:8000/api',
  firebase: {
    apiKey: '...',
    authDomain: '...',
    projectId: '...',
    appId: '...',
  },
};
```

Do not commit `.env` files or Firebase service account credentials.

### 3. Run with Docker (recommended)

Local development:

```bash
docker compose -f infra/docker-compose.yml up --build
```

VPS/production-style stack:

```bash
docker compose -f infra/docker-compose.prod.yml up -d --build
```

The production stack is self-contained on the VPS (reverse proxy + frontend SSR + backend + PostgreSQL). No Vercel/Firebase Hosting/Railway/Render/Fly hosting is used for the UX or API.

### 4. Database migrations

Generate the initial migration once (included in the repo as
`backend/migrations/versions/*_initial_schema.py`), then apply:

```bash
cd backend
alembic upgrade head
```

If the schema models change later:

```bash
alembic revision --autogenerate -m "describe change"
alembic upgrade head
```

If running inside Docker, execute the same command in the backend container.

### 5. Run locally without full Docker (optional)

```bash
# Terminal 1 — backend
cd backend
source .venv/bin/activate
flask --app app run --debug --port 8000

# Terminal 2 — frontend
cd frontend
npm start
```

Frontend: http://localhost:4200
Backend: http://localhost:8000/api

## Premium Ad Ranking

Ranking is computed server-side in `backend/app/ads/service.py` (`get_ranked_ads()`). Factors:

1. **Tier weight** — platinum > gold > silver > free
2. **Days remaining** — longer remaining premium gets a small boost
3. **Engagement** — comment count and view count
4. **Freshness** — newer ads get a slight bump

The ranking response contract is fixed: `{ items, total, page, pageSize }`.

Expired premium ads are demoted automatically by a scheduled job (every 15 minutes).

## Premium Activation (MVP)

There is no payment gateway in the MVP.

- Models publish free ads.
- A model can request a premium upgrade through private communication with the admin (off-platform).
- After verifying proof of payment privately, an admin grants premium through an admin-only backend action.
- Premium is granted for **7, 15, or 30 days** and recorded in an audit table (`premium_grants`).
- **Only trusted server-side admin actions may set or change premium tier/expiration.** The frontend never activates premium.

Future (post-traction): a payment provider may be added, but premium activation must still be server-side only (verified webhook/IPN).

## Media Handling

- Client requests a **signed upload URL** from `POST /api/media/sign`
- Client uploads directly to Bunny.net (no media passes through the API)
- Limits enforced server-side and client-side: **12 photos**, **2 videos**, **30s max video**, 10 MB max image
- Videos are transcoded by Bunny Stream; thumbnails generated automatically

## Auth

- Firebase Auth handles user identity (Google/Gmail and social providers).
- Frontend signs in with Firebase SDK and sends the Firebase ID token to the API.
- Backend verifies the token with Firebase Admin SDK, then maps the Firebase user to a local `models` profile.
- Authorization (ownership/admin roles) is enforced in the backend.

## Testing

```bash
cd backend && pytest
cd frontend && npm test
```

Minimum backend coverage: ranking contract/order, premium grant authorization, premium expiration/demotion, and comment/media validation.

## Deployment (Private VPS, Docker)

- Provision a private VPS with Docker + Docker Compose.
- Run the full stack with `infra/docker-compose.prod.yml`.
- Put a reverse proxy (Caddy/Nginx container) in front:
  - `/api/*` -> backend (Flask/Gunicorn)
  - `/*` -> frontend (Angular SSR Node server)
- Terminate TLS at the proxy.
- Store secrets as VPS env files or Docker secrets (never in git/images).
- Persist PostgreSQL data with a Docker volume and configure off-VPS backups.
- Enable firewall (80/443/SSH only), SSH key auth, updates, and log rotation.

## Legal & Compliance

This platform hosts user-generated content that may be adult-oriented. Before launch:

- Verify **age of all models** and maintain records (e.g., US 18 U.S.C. § 2257)
- Implement **content moderation** and a **reporting** mechanism
- Add **Terms of Service**, **Privacy Policy**, and **DMCA** process
- Consult a lawyer in your jurisdiction

## License

Proprietary — all rights reserved.
