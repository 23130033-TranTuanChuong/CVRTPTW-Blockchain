# CVRPTW Backend Bridge

Spring Boot API bridge between the React frontend and the Python AI service.

Request flow:

```text
React :5173 -> Spring Boot :8080 -> FastAPI :8000 -> OSRM + XGBoost + OR-Tools
```

## Endpoint

- `POST /api/v1/routes/optimize`
- Validates that `depot`, non-empty `fleet`, and non-empty `orders` are present.
- Forwards the request body to the AI service at `POST /api/v1/routes/optimize` and returns its status/body unchanged.
- Returns `503` with `AI_SERVICE_UNAVAILABLE` when the AI service cannot be reached.
- Returns `502` with `AI_SERVICE_ERROR` for other AI client failures.
- Returns `400` with `VALIDATION_ERROR` for missing required request sections.

## Configuration

`src/main/resources/application.properties`:

```properties
spring.application.name=backend
server.port=${SERVER_PORT:8080}
ai.service.base-url=${AI_SERVICE_BASE_URL:http://localhost:8000}
```

Override with environment variables if needed:

```powershell
$env:SERVER_PORT = "8080"
$env:AI_SERVICE_BASE_URL = "http://localhost:8000"
```

## Run

Start the AI service first on port `8000` (see `ai_service/README.md`).

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

Maven Wrapper is included, so Maven does not need to be installed globally. Java 21 is required.

## Test

```powershell
cd backend
.\mvnw.cmd test
```

Tests cover request validation, controller forwarding, AI error status passthrough, AI service unavailable handling, and Spring context startup.

## Notes

- No auth, persistence, or blockchain integration yet.
- Frontend Vite proxy routes `/api` to `http://localhost:8080`.
