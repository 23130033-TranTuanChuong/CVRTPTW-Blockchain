from pydantic import BaseModel, Field


class Depot(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    windowStart: str = "07:00"
    windowEnd: str = "20:00"


class VehicleType(BaseModel):
    typeId: str
    category: str | None = None
    capacityKg: float = Field(gt=0)
    fixedCost: float = Field(default=0, ge=0)
    costPerKm: float = Field(default=0, ge=0)
    count: int = Field(default=1, ge=1, le=50)


class Order(BaseModel):
    orderId: str
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    weightKg: float = Field(ge=0)
    windowStart: str
    windowEnd: str
    serviceMinutes: float = Field(default=5, ge=0)


class RouteRequest(BaseModel):
    scenarioSlot: str = "AUTO"
    plannedDate: str | None = None
    depot: Depot
    fleet: list[VehicleType] = Field(min_length=1)
    orders: list[Order] = Field(min_length=1)
    safetyBufferPercent: float = Field(default=5.0, ge=0, le=50)
    refinementIterations: int = Field(default=2, ge=1, le=5)
    hour: float | None = Field(default=None, ge=0, lt=24)
    dayOfWeek: int | None = Field(default=None, ge=0, le=6)
    isWeekend: int | None = Field(default=None, ge=0, le=1)


class RoutePlan(BaseModel):
    vehicleId: str
    stops: list[str]
    estimatedArrival: dict[str, str]
    waitMinutes: float
    timeWindowViolation: bool
    geometry: list[list[float]] = Field(default_factory=list)


class RouteResponse(BaseModel):
    solver: str = "OR_TOOLS_HVRPTW"
    travelTimeMatrixSource: str = "ML_PREDICTED_WITH_OSRM_FALLBACK"
    routes: list[RoutePlan]
    unassignedOrders: list[str]
    metrics: dict
    warnings: list[str] = Field(default_factory=list)
