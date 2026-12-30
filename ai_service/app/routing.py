import math
import os
from dataclasses import dataclass

import numpy as np
import requests
from ortools.constraint_solver import pywrapcp, routing_enums_pb2

from .schemas import Order, RoutePlan, RouteRequest, RouteResponse, VehicleType
from .traffic import (
    build_fallback_matrices,
    fetch_osrm_geometry,
    fetch_osrm_matrices,
    format_clock,
    format_hour_label,
    parse_clock_minutes,
    predict_traffic_matrix,
    relative_minutes,
    resolve_scenario,
    sanitize_matrices,
)

OSRM_ERRORS = (requests.RequestException, ValueError, KeyError, RuntimeError)
LATE_PENALTY_PER_MINUTE = 100
DROPPED_ORDER_PENALTY = 1_000_000


@dataclass
class Vehicle:
    vehicle_id: str
    capacity_kg: float


def expand_fleet(fleet: list[VehicleType]) -> list[Vehicle]:
    vehicles = []
    for spec in fleet:
        for index in range(spec.count):
            vehicle_id = spec.typeId if spec.count == 1 else f"{spec.typeId}-{index + 1}"
            vehicles.append(Vehicle(vehicle_id=vehicle_id, capacity_kg=spec.capacityKg))
    return vehicles


def _build_nodes(request: RouteRequest) -> list[tuple[float, float]]:
    return [(request.depot.lat, request.depot.lng)] + [
        (order.lat, order.lng) for order in request.orders
    ]


def _build_order_windows(request: RouteRequest, depot_start_min: int) -> list[tuple[int, int]]:
    windows = []
    for order in request.orders:
        ready = relative_minutes(order.windowStart, depot_start_min)
        due = relative_minutes(order.windowEnd, depot_start_min)
        if due < ready:
            due += 1440
        windows.append((ready, due))
    return windows


def _load_osrm_matrices(
    nodes: list[tuple[float, float]],
    warnings: list[str],
) -> tuple[np.ndarray, np.ndarray, str]:
    try:
        distances, durations = fetch_osrm_matrices(nodes)
        distances, durations, replaced = sanitize_matrices(distances, durations, nodes)
        if replaced:
            warnings.append(
                f"OSRM returned {replaced} missing/invalid matrix cells; filled with haversine estimate"
            )
        return distances, durations, "OSRM"
    except OSRM_ERRORS as exc:
        warnings.append(f"OSRM unavailable ({exc}); using haversine time estimates")
        distances, durations = build_fallback_matrices(nodes)
        distances, durations, _ = sanitize_matrices(distances, durations, nodes)
        return distances, durations, "HAVERSINE_FALLBACK"


def _attach_route_geometry(
    routes: list[RoutePlan],
    request: RouteRequest,
    nodes: list[tuple[float, float]],
    warnings: list[str],
) -> None:
    order_node_index = {order.orderId: index + 1 for index, order in enumerate(request.orders)}
    for route in routes:
        route_nodes = [0] + [order_node_index[order_id] for order_id in route.stops] + [0]
        try:
            route.geometry = fetch_osrm_geometry([nodes[index] for index in route_nodes])
        except OSRM_ERRORS:
            warnings.append(f"OSRM geometry unavailable for vehicle {route.vehicleId}")


def _extract_routes(
    solution,
    manager,
    routing,
    orders: list[Order],
    vehicles: list[Vehicle],
    time_matrix_min: np.ndarray,
    depot_start_min: int,
    order_windows_min: list[tuple[int, int]],
    order_service_min: list[int],
):
    routes: list[RoutePlan] = []
    visited_order_ids: set[str] = set()
    total_travel_min = 0.0
    total_wait_min = 0.0
    late_orders = 0
    departure_hour_by_node = {0: (depot_start_min / 60.0) % 24.0}

    for vehicle_index, vehicle in enumerate(vehicles):
        index = routing.Start(vehicle_index)
        node_path = []
        while not routing.IsEnd(index):
            node_path.append(manager.IndexToNode(index))
            index = solution.Value(routing.NextVar(index))
        node_path.append(manager.IndexToNode(index))
        if len(node_path) <= 2:
            continue

        stops = []
        estimated_arrival = {}
        wait_minutes = 0.0
        violation = False
        clock_at_service_end = 0.0

        for from_node, to_node in zip(node_path[:-1], node_path[1:]):
            if to_node == 0:
                continue
            travel = float(time_matrix_min[from_node, to_node])
            arrival = clock_at_service_end + travel
            ready, due = order_windows_min[to_node - 1]
            wait = max(0.0, float(ready) - arrival)
            service_start = arrival + wait
            order = orders[to_node - 1]
            stops.append(order.orderId)
            visited_order_ids.add(order.orderId)
            estimated_arrival[order.orderId] = format_clock(depot_start_min + arrival)
            wait_minutes += wait
            total_travel_min += travel
            total_wait_min += wait
            if service_start > due:
                violation = True
                late_orders += 1
            clock_at_service_end = service_start + order_service_min[to_node - 1]
            departure_hour_by_node[to_node] = (
                (depot_start_min + clock_at_service_end) / 60.0
            ) % 24.0

        routes.append(RoutePlan(
            vehicleId=vehicle.vehicle_id,
            stops=stops,
            estimatedArrival=estimated_arrival,
            waitMinutes=round(wait_minutes, 2),
            timeWindowViolation=violation,
        ))

    return (
        routes,
        visited_order_ids,
        total_travel_min,
        total_wait_min,
        late_orders,
        departure_hour_by_node,
    )


def _build_routing_model(
    num_nodes: int,
    num_vehicles: int,
    time_matrix_min: np.ndarray,
    order_service_min: list[int],
    order_demands_kg: list[int],
    order_windows_min: list[tuple[int, int]],
    capacities: list[int],
    horizon_min: int,
):
    manager = pywrapcp.RoutingIndexManager(num_nodes, num_vehicles, 0)
    routing = pywrapcp.RoutingModel(manager)

    def time_callback(from_idx, to_idx):
        from_node, to_node = manager.IndexToNode(from_idx), manager.IndexToNode(to_idx)
        service = order_service_min[from_node - 1] if from_node > 0 else 0
        return int(time_matrix_min[from_node, to_node] + service)

    transit_cb_idx = routing.RegisterTransitCallback(time_callback)
    routing.SetArcCostEvaluatorOfAllVehicles(transit_cb_idx)

    def demand_callback(from_idx):
        node = manager.IndexToNode(from_idx)
        return order_demands_kg[node - 1] if node > 0 else 0

    demand_cb_idx = routing.RegisterUnaryTransitCallback(demand_callback)
    routing.AddDimensionWithVehicleCapacity(
        demand_cb_idx, 0, capacities, True, "Capacity"
    )

    routing.AddDimension(transit_cb_idx, horizon_min, horizon_min, False, "Time")
    time_dim = routing.GetDimensionOrDie("Time")
    for vehicle_index in range(num_vehicles):
        time_dim.CumulVar(routing.Start(vehicle_index)).SetRange(0, 0)
        time_dim.CumulVar(routing.End(vehicle_index)).SetRange(0, horizon_min)

    for node_idx, (ready, due) in enumerate(order_windows_min, start=1):
        index = manager.NodeToIndex(node_idx)
        time_dim.CumulVar(index).SetMin(ready)
        time_dim.SetCumulVarSoftUpperBound(index, due, LATE_PENALTY_PER_MINUTE)
        routing.AddDisjunction([index], DROPPED_ORDER_PENALTY)

    return manager, routing


def solve_cvrptw(
    orders: list[Order],
    vehicles: list[Vehicle],
    time_matrix_sec: np.ndarray,
    depot_start_min: int,
    depot_window_end_min: int,
    order_windows_min: list[tuple[int, int]],
    order_service_min: list[int],
    order_demands_kg: list[int],
    solver_time_limit_seconds: int,
) -> tuple[list[RoutePlan], list[str], dict, dict[int, float]]:
    num_nodes = len(orders) + 1
    num_vehicles = len(vehicles)
    time_matrix_min = np.rint(np.nan_to_num(time_matrix_sec, nan=600.0) / 60.0).astype(int)
    time_matrix_min = np.maximum(time_matrix_min, 0)

    horizon_min = max(
        depot_window_end_min,
        max((due for _, due in order_windows_min), default=0) + 60,
        int(time_matrix_min.max()) + sum(order_service_min) + 60,
    )
    horizon_min = min(horizon_min, 24 * 60)
    capacities = [max(1, int(math.floor(vehicle.capacity_kg))) for vehicle in vehicles]

    manager, routing = _build_routing_model(
        num_nodes=num_nodes,
        num_vehicles=num_vehicles,
        time_matrix_min=time_matrix_min,
        order_service_min=order_service_min,
        order_demands_kg=order_demands_kg,
        order_windows_min=order_windows_min,
        capacities=capacities,
        horizon_min=horizon_min,
    )

    search_params = pywrapcp.DefaultRoutingSearchParameters()
    search_params.first_solution_strategy = (
        routing_enums_pb2.FirstSolutionStrategy.PARALLEL_CHEAPEST_INSERTION
    )
    search_params.local_search_metaheuristic = (
        routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    )
    search_params.time_limit.seconds = solver_time_limit_seconds

    solution = routing.SolveWithParameters(search_params)
    if solution is None:
        raise RuntimeError("OR-Tools could not find a feasible route plan")

    (
        routes,
        visited_order_ids,
        total_travel_min,
        total_wait_min,
        late_orders,
        departure_hour_by_node,
    ) = _extract_routes(
        solution=solution,
        manager=manager,
        routing=routing,
        orders=orders,
        vehicles=vehicles,
        time_matrix_min=time_matrix_min,
        depot_start_min=depot_start_min,
        order_windows_min=order_windows_min,
        order_service_min=order_service_min,
    )
    unassigned = [order.orderId for order in orders if order.orderId not in visited_order_ids]
    metrics = {
        "orders": len(orders),
        "vehiclesUsed": len(routes),
        "vehiclesAvailable": num_vehicles,
        "totalTravelMinutes": round(total_travel_min, 2),
        "totalWaitMinutes": round(total_wait_min, 2),
        "lateOrders": late_orders,
        "unassignedOrders": len(unassigned),
        "solverTimeLimitSeconds": solver_time_limit_seconds,
    }
    return routes, unassigned, metrics, departure_hour_by_node


def optimize_routes(request: RouteRequest) -> RouteResponse:
    warnings: list[str] = []
    hour, day_of_week, is_weekend, scenario_source = resolve_scenario(request)
    if any(spec.fixedCost or spec.costPerKm for spec in request.fleet):
        warnings.append(
            "fixedCost/costPerKm accepted but not included in prototype objective; solver minimizes travel time"
        )

    depot_start_min = parse_clock_minutes(request.depot.windowStart)
    depot_end_min = relative_minutes(request.depot.windowEnd, depot_start_min) or 1440
    nodes = _build_nodes(request)
    order_windows_min = _build_order_windows(request, depot_start_min)

    osrm_dist, osrm_dur, matrix_backend = _load_osrm_matrices(nodes, warnings)
    vehicles = expand_fleet(request.fleet)
    order_service_min = [max(0, int(round(order.serviceMinutes))) for order in request.orders]
    order_demands_kg = [max(1, int(math.ceil(order.weightKg))) for order in request.orders]
    solver_time_limit_seconds = int(os.getenv("SOLVER_TIME_LIMIT_SECONDS", "5"))
    buffer_multiplier = 1.0 + request.safetyBufferPercent / 100.0
    origin_hours = [hour] * len(nodes)

    for round_index in range(request.refinementIterations + 1):
        ai_dur, mean_ratio = predict_traffic_matrix(
            nodes, osrm_dist, osrm_dur, origin_hours, day_of_week, is_weekend
        )
        routing_dur = ai_dur * buffer_multiplier
        routes, unassigned, metrics, departure_hour_by_node = solve_cvrptw(
            orders=request.orders,
            vehicles=vehicles,
            time_matrix_sec=routing_dur,
            depot_start_min=depot_start_min,
            depot_window_end_min=depot_end_min,
            order_windows_min=order_windows_min,
            order_service_min=order_service_min,
            order_demands_kg=order_demands_kg,
            solver_time_limit_seconds=solver_time_limit_seconds,
        )
        if round_index < request.refinementIterations:
            origin_hours = [
                departure_hour_by_node.get(node_index, hour)
                for node_index in range(len(nodes))
            ]

    if matrix_backend == "OSRM":
        _attach_route_geometry(routes, request, nodes, warnings)

    metrics.update({
        "safetyBufferPercent": request.safetyBufferPercent,
        "refinementIterations": request.refinementIterations,
        "averageCongestionRatio": round(mean_ratio, 4),
        "matrixBackend": matrix_backend,
        "scenarioHour": round(hour, 4),
        "trafficHourLabel": format_hour_label(hour),
        "scenarioDayOfWeek": day_of_week,
        "scenarioIsWeekend": is_weekend,
        "scenarioSource": scenario_source,
    })
    return RouteResponse(
        routes=routes,
        unassignedOrders=unassigned,
        metrics=metrics,
        warnings=warnings,
    )
