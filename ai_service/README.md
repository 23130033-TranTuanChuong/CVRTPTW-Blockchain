# AI Route Planning Service (Prototype)

Python FastAPI service for the CVRPTW route-planning flow.

Flow:

1. Spring Boot sends depot, fleet, orders, and planned delivery date.
2. Service derives the traffic hour from order delivery windows automatically.
3. Service calls OSRM Table API to get the road distance and duration matrix.
4. XGBoost model `best_hcm_traffic_model.pkl` predicts a congestion ratio for each origin-destination pair at the initial traffic hour.
5. Predicted duration = OSRM duration * congestion ratio.
6. Apply safety buffer: `duration * (1 + safetyBufferPercent / 100)`.
7. OR-Tools solves heterogeneous capacitated VRPTW with soft time windows.
8. Refine time-dependent prediction: take each visited node's departure hour from the current routes, predict congestion ratios again at those hours, update the matrix, and re-solve. Repeat `refinementIterations` times. OSRM matrix is fetched once; only the local model and solver rerun.
9. Return routes, arrival times, wait time, violations, and metrics.

## Run

```powershell
cd ai_service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

Swagger UI: `http://localhost:8000/docs`

Test endpoint:

```powershell
curl.exe -X POST "http://localhost:8000/api/v1/routes/optimize" `
  -H "Content-Type: application/json" `
  --data-binary "@samples/route-plan.request.json"
```

Health check:

```powershell
curl.exe http://localhost:8000/health
```

Run unit tests (OSRM is mocked):

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

## Endpoint

`POST /api/v1/routes/optimize`

Request fields follow `contracts/api/route-plan.sample.json`, plus optional prototype fields:

| Field | Default | Meaning |
|---|---|---|
| `scenarioSlot` | `AUTO` | `AUTO` derives hour from orders; explicit `PEAK_MORNING`, `OFFPEAK`, `PEAK_EVENING`, `WEEKEND_MORNING` still supported for override |
| `plannedDate` | server today | `YYYY-MM-DD`; determines weekday/weekend |
| `safetyBufferPercent` | `5.0` | Buffer added to predicted travel time |
| `refinementIterations` | `2` | Number of time-dependent re-solve rounds (1-5). Each round reuses the cached OSRM matrix and calls the local model again using route departure hours |
| `fleet[].count` | `1` | Number of vehicles of this type |
| `hour`, `dayOfWeek`, `isWeekend` | derived | Override traffic features directly |

Auto traffic hour rule: median of order delivery window midpoints. Example: orders around `17:00 - 18:00` predict traffic at `17:30`. `plannedDate` decides `day_of_week` and `is_weekend`. Response metrics include `trafficHourLabel` and `scenarioSource`.

Supported time windows: `HH:MM`, interpreted relative to `depot.windowStart`.
Orders with `windowEnd` earlier than `windowStart` are treated as next-day windows.

Response follows the contract fields:

- `solver`: `OR_TOOLS_HVRPTW`
- `travelTimeMatrixSource`: `ML_PREDICTED_WITH_OSRM_FALLBACK`
- `routes[]`: `vehicleId`, `stops`, `estimatedArrival`, `waitMinutes`, `timeWindowViolation`, `geometry`
  - `geometry` is a list of `[lat, lng]` points from OSRM route API, used by frontend map. Empty if OSRM geometry fails.
- `unassignedOrders[]`
- Extra prototype fields: `metrics`, `warnings`

## Configuration

| Environment variable | Default | Meaning |
|---|---|---|
| `MODEL_PATH` | `models/best_hcm_traffic_model.pkl` | Trained XGBoost model |
| `OSRM_BASE_URL` | `http://router.project-osrm.org` | OSRM server, use self-hosted for production |
| `OSRM_TIMEOUT_SECONDS` | `20` | OSRM request timeout |
| `SOLVER_TIME_LIMIT_SECONDS` | `5` | OR-Tools search limit |

Copy `.env.example` values into your shell or deployment config. The app reads process environment variables.

## Prototype limits

- Model was trained on Ho Chi Minh City data only; accuracy outside HCMC is not guaranteed.
- `fixedCost` and `costPerKm` are accepted from the contract but not included in the solver objective. The prototype minimizes travel time.
- OSRM public server is rate-limited. Set `OSRM_BASE_URL` to a self-hosted OSRM instance before production use.
- If OSRM fails, the service falls back to haversine estimates at 25 km/h and adds a warning. `metrics.matrixBackend` shows `OSRM` or `HAVERSINE_FALLBACK`.
- All vehicles start at the depot at `depot.windowStart`. There is no multi-depot or multi-day planning.
- No auth, database, retries, or request persistence in the prototype.
- Time matrix is rounded to integer minutes before OR-Tools, matching the training notebook.
- Time-dependent prediction is iterative, not exact: each round predicts arcs using departure hours from the previous solution. Unvisited origins fall back to the initial traffic hour.
