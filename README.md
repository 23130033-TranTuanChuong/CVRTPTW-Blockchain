# CVRTPTW Blockchain

Route-planning prototype and blockchain modules for CVRPTW.

## Full-stack Docker

The route planner stack is three containers:

```text
Browser -> frontend (Nginx :80, published as host :8080)
             |-- static React files
             `-- /api/ -> backend (Spring Boot :8080, internal)
                            `-- ai-service (FastAPI :8000, internal)
```

Only the frontend container is published to the host. Backend and AI service stay on the internal Docker network.

### Run

```powershell
docker compose build
docker compose up -d
docker compose ps
```

Open `http://localhost:8080`.

Check logs:

```powershell
docker compose logs -f
```

Stop:

```powershell
docker compose down
```

### Configuration

Copy `.env.example` to `.env` and adjust values if needed:

```dotenv
APP_PORT=8080
OSRM_BASE_URL=http://router.project-osrm.org
OSRM_TIMEOUT_SECONDS=20
SOLVER_TIME_LIMIT_SECONDS=5
```

- `APP_PORT`: host port for the Nginx frontend container.
- `OSRM_BASE_URL`: OSRM server used by the AI service. The public demo server is rate-limited; use a self-hosted OSRM instance for production.
- On Linux, if OSRM runs on the host, `OSRM_BASE_URL` can be set to `http://host.docker.internal:5000`; Compose maps `host.docker.internal` for the AI service.
- If OSRM fails, the AI service falls back to haversine estimates and returns a warning.

### Local development without Docker

- AI service: `ai_service/README.md`
- Backend: `backend/README.md`
- Frontend: `frontend/README.md`

## Blockchain

The Solidity contract, Hardhat tests, and relayer are under `blockchain/` and `contracts/blockchain/`. They are not wired into the route-planning Docker stack yet.
