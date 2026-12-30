export interface Depot {
  lat: number;
  lng: number;
  windowStart: string;
  windowEnd: string;
}

export interface VehicleType {
  typeId: string;
  category?: string;
  capacityKg: number;
  fixedCost?: number;
  costPerKm?: number;
  count?: number;
}

export interface Order {
  orderId: string;
  lat: number;
  lng: number;
  weightKg: number;
  windowStart: string;
  windowEnd: string;
  serviceMinutes: number;
}

export interface RouteRequest {
  scenarioSlot: string;
  plannedDate?: string;
  safetyBufferPercent: number;
  refinementIterations?: number;
  depot: Depot;
  fleet: VehicleType[];
  orders: Order[];
}

export interface RoutePlan {
  vehicleId: string;
  stops: string[];
  estimatedArrival: Record<string, string>;
  waitMinutes: number;
  timeWindowViolation: boolean;
  geometry?: number[][];
}

export interface RouteResponse {
  solver: string;
  travelTimeMatrixSource: string;
  routes: RoutePlan[];
  unassignedOrders: string[];
  metrics: Record<string, number | string>;
  warnings: string[];
}
