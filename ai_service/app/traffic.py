import os
import re
import statistics
from datetime import date
from functools import lru_cache
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import requests

from .schemas import RouteRequest

CENTER_LAT, CENTER_LNG = 10.7725, 106.6980
DEFAULT_OSRM_BASE_URL = "http://router.project-osrm.org"
DEFAULT_MODEL_PATH = Path(__file__).resolve().parent.parent / "models" / "best_hcm_traffic_model.pkl"

FEATURES = [
    "origin_lat", "origin_lng", "dest_lat", "dest_lng",
    "origin_dist_center", "dest_dist_center",
    "haversine_km", "bearing", "detour_factor",
    "osrm_distance", "osrm_duration", "osrm_speed_kmh",
    "hour", "sin_hour", "cos_hour", "day_of_week", "is_weekend",
]

SCENARIO_SLOTS = {
    "PEAK_MORNING": (7.5, 2, 0),
    "MORNING_PEAK": (7.5, 2, 0),
    "OFFPEAK": (14.0, 2, 0),
    "OFF_PEAK": (14.0, 2, 0),
    "PEAK_EVENING": (17.5, 2, 0),
    "EVENING_PEAK": (17.5, 2, 0),
    "WEEKEND_MORNING": (10.0, 6, 1),
    "WEEKEND": (10.0, 6, 1),
}


def haversine_km(lat1, lng1, lat2, lng2):
    lat1, lng1, lat2, lng2 = map(np.radians, [lat1, lng1, lat2, lng2])
    dlat, dlng = lat2 - lat1, lng2 - lng1
    a = np.sin(dlat / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin(dlng / 2) ** 2
    return float(2 * 6371.0 * np.arcsin(np.sqrt(a)))


def bearing_deg(lat1, lng1, lat2, lng2):
    lat1, lng1, lat2, lng2 = map(np.radians, [lat1, lng1, lat2, lng2])
    dlng = lng2 - lng1
    x = np.sin(dlng) * np.cos(lat2)
    y = np.cos(lat1) * np.sin(lat2) - np.sin(lat1) * np.cos(lat2) * np.cos(dlng)
    return float((np.degrees(np.arctan2(x, y)) + 360) % 360)


@lru_cache(maxsize=4)
def load_model(path: str):
    return joblib.load(path)


def get_model():
    return load_model(os.getenv("MODEL_PATH", str(DEFAULT_MODEL_PATH)))


def parse_clock_minutes(value: str) -> int:
    match = re.fullmatch(r"(\d{1,2}):(\d{2})", value.strip())
    if not match:
        raise ValueError(f"Invalid time '{value}', expected HH:MM")
    hour, minute = int(match.group(1)), int(match.group(2))
    if hour > 23 or minute > 59:
        raise ValueError(f"Invalid time '{value}', expected HH:MM")
    return hour * 60 + minute


def relative_minutes(value: str, base_minutes: int) -> int:
    delta = parse_clock_minutes(value) - base_minutes
    return delta + 1440 if delta < 0 else delta


def format_clock(total_minutes: int) -> str:
    total_minutes = int(round(total_minutes)) % 1440
    return f"{total_minutes // 60:02d}:{total_minutes % 60:02d}"


def format_hour_label(hour: float) -> str:
    return format_clock(hour * 60)


def infer_hour_from_orders(request: RouteRequest) -> float:
    midpoints = []
    for order in request.orders:
        start = parse_clock_minutes(order.windowStart)
        end = parse_clock_minutes(order.windowEnd)
        if end < start:
            end += 1440
        midpoints.append(((start + end) / 2.0) % 1440.0)
    return (statistics.median(midpoints) / 60.0) % 24.0


def infer_day_from_date(planned_date: str | None) -> tuple[int, int]:
    if planned_date:
        try:
            parsed = date.fromisoformat(planned_date)
        except ValueError as exc:
            raise ValueError(f"Invalid plannedDate '{planned_date}', expected YYYY-MM-DD") from exc
    else:
        parsed = date.today()
    day_of_week = parsed.weekday()
    return day_of_week, int(day_of_week >= 5)


def resolve_scenario(request: RouteRequest) -> tuple[float, int, int, str]:
    slot_name = (request.scenarioSlot or "AUTO").strip().upper()
    if request.hour is not None or slot_name in {"", "AUTO", "AUTO_ORDER_TIME"}:
        hour = request.hour if request.hour is not None else infer_hour_from_orders(request)
        day_of_week, is_weekend = infer_day_from_date(request.plannedDate)
        source = "AUTO_FROM_ORDER_TIME" if request.hour is None else "REQUEST_OVERRIDE"
    else:
        slot = SCENARIO_SLOTS.get(slot_name)
        if slot is None:
            allowed = ", ".join(sorted(SCENARIO_SLOTS))
            raise ValueError(f"Unknown scenarioSlot '{request.scenarioSlot}'. Allowed: {allowed}, AUTO")
        hour, day_of_week, is_weekend = slot
        source = "SCENARIO_SLOT_OVERRIDE"
    if request.dayOfWeek is not None:
        day_of_week = request.dayOfWeek
    if request.isWeekend is not None:
        is_weekend = request.isWeekend
    return hour, day_of_week, is_weekend, source


def _osrm_request(path: str, coords: str, params: dict) -> dict:
    base_url = os.getenv("OSRM_BASE_URL", DEFAULT_OSRM_BASE_URL).rstrip("/")
    timeout = float(os.getenv("OSRM_TIMEOUT_SECONDS", "20"))
    response = requests.get(f"{base_url}{path}{coords}", params=params, timeout=timeout)
    response.raise_for_status()
    return response.json()


def fetch_osrm_matrices(nodes: list[tuple[float, float]]) -> tuple[np.ndarray, np.ndarray]:
    coords = ";".join(f"{lng},{lat}" for lat, lng in nodes)
    payload = _osrm_request("/table/v1/driving/", coords, {"annotations": "distance,duration"})
    if payload.get("code") != "Ok":
        raise RuntimeError(f"OSRM error: {payload.get('code')} {payload.get('message', '')}".strip())
    distances = np.asarray(payload["distances"], dtype=float)
    durations = np.asarray(payload["durations"], dtype=float)
    expected_shape = (len(nodes), len(nodes))
    if distances.shape != expected_shape or durations.shape != expected_shape:
        raise RuntimeError("OSRM returned an invalid matrix shape")
    return distances, durations


def fetch_osrm_geometry(nodes: list[tuple[float, float]]) -> list[list[float]]:
    coords = ";".join(f"{lng},{lat}" for lat, lng in nodes)
    payload = _osrm_request(
        "/route/v1/driving/",
        coords,
        {"overview": "full", "geometries": "geojson"},
    )
    if payload.get("code") != "Ok" or not payload.get("routes"):
        raise RuntimeError(f"OSRM route error: {payload.get('code', 'Unknown')}")
    coordinates = payload["routes"][0]["geometry"]["coordinates"]
    return [[float(lat), float(lng)] for lng, lat in coordinates]


def build_fallback_matrices(nodes: list[tuple[float, float]]) -> tuple[np.ndarray, np.ndarray]:
    n = len(nodes)
    distances = np.zeros((n, n), dtype=float)
    durations = np.zeros((n, n), dtype=float)
    for i in range(n):
        for j in range(n):
            if i == j:
                continue
            road_km = max(0.001, haversine_km(*nodes[i], *nodes[j]) * 1.3)
            distances[i, j] = road_km * 1000.0
            durations[i, j] = road_km / 25.0 * 3600.0
    return distances, durations


def sanitize_matrices(
    distances: np.ndarray,
    durations: np.ndarray,
    nodes: list[tuple[float, float]],
) -> tuple[np.ndarray, np.ndarray, int]:
    fallback_dist, fallback_dur = build_fallback_matrices(nodes)
    dist = np.array(distances, dtype=float, copy=True)
    dur = np.array(durations, dtype=float, copy=True)
    replaced = 0
    for i in range(len(nodes)):
        for j in range(len(nodes)):
            if i == j:
                dist[i, j] = 0.0
                dur[i, j] = 0.0
                continue
            if not np.isfinite(dist[i, j]) or dist[i, j] <= 0:
                dist[i, j] = fallback_dist[i, j]
                replaced += 1
            if not np.isfinite(dur[i, j]) or dur[i, j] <= 0:
                dur[i, j] = fallback_dur[i, j]
                replaced += 1
            dist[i, j] = max(1.0, dist[i, j])
            dur[i, j] = max(1.0, dur[i, j])
    return dist, dur, replaced


def predict_traffic_matrix(
    nodes: list[tuple[float, float]],
    osrm_dist: np.ndarray,
    osrm_dur: np.ndarray,
    hour: float | list[float],
    day_of_week: int,
    is_weekend: int,
) -> tuple[np.ndarray, float]:
    hours = [float(hour) % 24.0] * len(nodes) if np.isscalar(hour) else [
        float(value) % 24.0 for value in hour
    ]
    if len(hours) != len(nodes):
        raise ValueError(f"Expected {len(nodes)} origin hours, got {len(hours)}")

    rows = []
    pairs = []
    for i, (o_lat, o_lng) in enumerate(nodes):
        origin_hour = hours[i]
        sin_hour = float(np.sin(2 * np.pi * origin_hour / 24.0))
        cos_hour = float(np.cos(2 * np.pi * origin_hour / 24.0))
        for j, (d_lat, d_lng) in enumerate(nodes):
            if i == j:
                continue
            hav = haversine_km(o_lat, o_lng, d_lat, d_lng)
            dist_m = float(osrm_dist[i, j])
            dur_s = max(1.0, float(osrm_dur[i, j]))
            rows.append({
                "origin_lat": o_lat,
                "origin_lng": o_lng,
                "dest_lat": d_lat,
                "dest_lng": d_lng,
                "origin_dist_center": haversine_km(o_lat, o_lng, CENTER_LAT, CENTER_LNG),
                "dest_dist_center": haversine_km(d_lat, d_lng, CENTER_LAT, CENTER_LNG),
                "haversine_km": hav,
                "bearing": bearing_deg(o_lat, o_lng, d_lat, d_lng),
                "detour_factor": (dist_m / 1000.0) / (hav + 1e-5),
                "osrm_distance": dist_m,
                "osrm_duration": dur_s,
                "osrm_speed_kmh": (dist_m / 1000.0) / (dur_s / 3600.0),
                "hour": origin_hour,
                "sin_hour": sin_hour,
                "cos_hour": cos_hour,
                "day_of_week": day_of_week,
                "is_weekend": is_weekend,
            })
            pairs.append((i, j, dur_s))

    features = pd.DataFrame(rows, columns=FEATURES)
    ratios = np.clip(np.asarray(get_model().predict(features), dtype=float), 0.1, 5.0)
    matrix = np.zeros((len(nodes), len(nodes)), dtype=float)
    for (i, j, dur_s), ratio in zip(pairs, ratios):
        matrix[i, j] = dur_s * ratio
    return matrix, float(ratios.mean())
