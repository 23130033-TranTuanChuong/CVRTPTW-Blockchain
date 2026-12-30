from fastapi import FastAPI, HTTPException

from .routing import optimize_routes
from .schemas import RouteRequest, RouteResponse

app = FastAPI(title="CVRPTW AI Service", version="0.1.0")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/api/v1/routes/optimize", response_model=RouteResponse)
def optimize(request: RouteRequest):
    try:
        return optimize_routes(request)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
