import json
import os
import unittest
from pathlib import Path
from unittest.mock import patch

import numpy as np
from fastapi.testclient import TestClient

from app.main import app
from app.routing import (
    build_fallback_matrices,
    optimize_routes,
    parse_clock_minutes,
    relative_minutes,
)
from app.schemas import RouteRequest
from app.traffic import predict_traffic_matrix

SAMPLE_REQUEST = Path(__file__).resolve().parent.parent / "samples" / "route-plan.request.json"


def fake_osrm(nodes):
    return build_fallback_matrices(nodes)


def fake_geometry(nodes):
    return [[lat, lng] for lat, lng in nodes]


ENV_PATCH = patch.dict(os.environ, {"SOLVER_TIME_LIMIT_SECONDS": "1"})


def setUpModule():
    ENV_PATCH.start()


def tearDownModule():
    ENV_PATCH.stop()


class RoutingUnitTests(unittest.TestCase):
    def test_clock_helpers(self):
        self.assertEqual(parse_clock_minutes("07:30"), 450)
        self.assertEqual(relative_minutes("08:30", 420), 90)
        self.assertEqual(relative_minutes("01:00", 22 * 60), 180)

    def test_fallback_matrix_is_positive_off_diagonal(self):
        nodes = [(10.7769, 106.7009), (10.7901, 106.6822)]
        dist, dur = build_fallback_matrices(nodes)
        self.assertEqual(dist.shape, (2, 2))
        self.assertEqual(dist[0, 0], 0)
        self.assertGreater(dist[0, 1], 0)
        self.assertGreater(dur[1, 0], 0)

    def test_predict_traffic_matrix_uses_hour_per_origin(self):
        nodes = [(10.7769, 106.7009), (10.7901, 106.6822)]
        distances = np.array([[0.0, 1000.0], [1000.0, 0.0]])
        durations = np.array([[0.0, 100.0], [100.0, 0.0]])
        seen_hours = []

        class FakeModel:
            def predict(self, features):
                seen_hours.extend(features["hour"].tolist())
                return np.ones(len(features))

        with patch("app.traffic.get_model", return_value=FakeModel()):
            matrix, mean_ratio = predict_traffic_matrix(
                nodes, distances, durations, [8.0, 17.0], 1, 0
            )

        self.assertEqual(seen_hours, [8.0, 17.0])
        self.assertAlmostEqual(mean_ratio, 1.0)
        self.assertAlmostEqual(matrix[0, 1], 100.0)
        self.assertAlmostEqual(matrix[1, 0], 100.0)

    @patch("app.routing.predict_traffic_matrix")
    @patch("app.routing.solve_cvrptw")
    @patch("app.routing.fetch_osrm_matrices", side_effect=fake_osrm)
    def test_refinement_reuses_osrm_and_updates_origin_hours(
        self, mock_osrm, mock_solve, mock_predict
    ):
        payload = json.loads(SAMPLE_REQUEST.read_text(encoding="utf-8"))
        payload["hour"] = 8.0
        payload["refinementIterations"] = 2
        request = RouteRequest.model_validate(payload)
        seen_hours = []

        def fake_predict(nodes, dist, dur, hours, day_of_week, is_weekend):
            seen_hours.append(list(hours))
            return np.full((len(nodes), len(nodes)), 600.0), 1.2

        mock_predict.side_effect = fake_predict
        departure_hours = {0: 8.0, 1: 9.5, 2: 10.25, 3: 11.0}

        def fake_solve(**kwargs):
            return [], [order.orderId for order in kwargs["orders"]], {}, departure_hours

        mock_solve.side_effect = fake_solve
        response = optimize_routes(request)

        mock_osrm.assert_called_once()
        self.assertEqual(len(seen_hours), 3)
        self.assertEqual(seen_hours[0], [8.0, 8.0, 8.0, 8.0])
        self.assertEqual(seen_hours[1], [8.0, 9.5, 10.25, 11.0])
        self.assertEqual(seen_hours[2], [8.0, 9.5, 10.25, 11.0])
        self.assertEqual(response.metrics["refinementIterations"], 2)

    @patch("app.routing.fetch_osrm_geometry", side_effect=fake_geometry)
    @patch("app.routing.fetch_osrm_matrices", side_effect=fake_osrm)
    def test_refinement_uses_route_departure_hours(self, _mock, _mock_geometry):
        payload = json.loads(SAMPLE_REQUEST.read_text(encoding="utf-8"))
        payload["hour"] = 8.0
        payload["refinementIterations"] = 1
        request = RouteRequest.model_validate(payload)
        seen_hours = []
        real_predict = predict_traffic_matrix

        def spy_predict(nodes, dist, dur, hour, day_of_week, is_weekend):
            seen_hours.append([hour] * len(nodes) if np.isscalar(hour) else list(hour))
            return real_predict(nodes, dist, dur, hour, day_of_week, is_weekend)

        with patch("app.routing.predict_traffic_matrix", side_effect=spy_predict):
            response = optimize_routes(request)

        self.assertEqual(len(seen_hours), 2)
        self.assertEqual(seen_hours[0], [8.0] * len(request.orders + [request.depot]))
        self.assertEqual(seen_hours[1][0], 7.0)
        self.assertTrue(any(value != 8.0 for value in seen_hours[1][1:]))
        self.assertTrue(response.routes)

    @patch("app.routing.fetch_osrm_geometry", side_effect=fake_geometry)
    @patch("app.routing.fetch_osrm_matrices", side_effect=fake_osrm)
    def test_optimize_returns_contract_fields(self, _mock, _mock_geometry):
        request = RouteRequest.model_validate(json.loads(SAMPLE_REQUEST.read_text(encoding="utf-8")))
        response = optimize_routes(request)
        self.assertEqual(response.solver, "OR_TOOLS_HVRPTW")
        self.assertEqual(response.travelTimeMatrixSource, "ML_PREDICTED_WITH_OSRM_FALLBACK")
        self.assertTrue(response.routes)
        self.assertEqual(response.metrics["matrixBackend"], "OSRM")
        self.assertEqual(response.metrics["safetyBufferPercent"], 5.0)
        assigned = [stop for route in response.routes for stop in route.stops]
        self.assertEqual(len(assigned) + len(response.unassignedOrders), len(request.orders))
        self.assertTrue(response.routes[0].geometry)

    @patch("app.routing.fetch_osrm_geometry", side_effect=fake_geometry)
    @patch("app.routing.fetch_osrm_matrices", side_effect=fake_osrm)
    def test_auto_scenario_uses_order_time_and_planned_date(self, _mock, _mock_geometry):
        payload = json.loads(SAMPLE_REQUEST.read_text(encoding="utf-8"))
        payload["scenarioSlot"] = "AUTO"
        payload["plannedDate"] = "2026-12-29"
        payload["orders"] = [{
            "orderId": "ORD-2026-0001",
            "lat": 10.7901,
            "lng": 106.6822,
            "weightKg": 12,
            "windowStart": "17:00",
            "windowEnd": "18:00",
            "serviceMinutes": 10,
        }]
        request = RouteRequest.model_validate(payload)
        response = optimize_routes(request)
        self.assertEqual(response.metrics["scenarioSource"], "AUTO_FROM_ORDER_TIME")
        self.assertEqual(response.metrics["trafficHourLabel"], "17:30")
        self.assertEqual(response.metrics["scenarioDayOfWeek"], 1)
        self.assertEqual(response.metrics["scenarioIsWeekend"], 0)

    @patch("app.routing.fetch_osrm_geometry", side_effect=fake_geometry)
    @patch("app.routing.fetch_osrm_matrices", side_effect=fake_osrm)
    def test_auto_scenario_weekend_date(self, _mock, _mock_geometry):
        payload = json.loads(SAMPLE_REQUEST.read_text(encoding="utf-8"))
        payload["scenarioSlot"] = "AUTO"
        payload["plannedDate"] = "2026-12-27"
        request = RouteRequest.model_validate(payload)
        response = optimize_routes(request)
        self.assertEqual(response.metrics["scenarioDayOfWeek"], 6)
        self.assertEqual(response.metrics["scenarioIsWeekend"], 1)

    @patch("app.routing.fetch_osrm_matrices", side_effect=RuntimeError("offline"))
    def test_optimize_uses_fallback_when_osrm_fails(self, _mock):
        request = RouteRequest.model_validate(json.loads(SAMPLE_REQUEST.read_text(encoding="utf-8")))
        response = optimize_routes(request)
        self.assertEqual(response.metrics["matrixBackend"], "HAVERSINE_FALLBACK")
        self.assertTrue(any("OSRM unavailable" in warning for warning in response.warnings))

    @patch("app.routing.fetch_osrm_matrices", side_effect=fake_osrm)
    def test_capacity_overflow_marks_unassigned(self, _mock):
        payload = json.loads(SAMPLE_REQUEST.read_text(encoding="utf-8"))
        payload["fleet"] = [{"typeId": "SMALL", "capacityKg": 5}]
        payload["orders"] = [payload["orders"][0]]
        payload["orders"][0]["weightKg"] = 10
        request = RouteRequest.model_validate(payload)
        response = optimize_routes(request)
        self.assertEqual(response.routes, [])
        self.assertEqual(response.unassignedOrders, ["ORD-2026-0001"])


class ApiTests(unittest.TestCase):
    def test_health(self):
        client = TestClient(app)
        response = client.get("/health")
        self.assertEqual(response.status_code, 200)

    @patch("app.routing.fetch_osrm_geometry", side_effect=fake_geometry)
    @patch("app.routing.fetch_osrm_matrices", side_effect=fake_osrm)
    def test_optimize_endpoint(self, _mock, _mock_geometry):
        client = TestClient(app)
        payload = json.loads(SAMPLE_REQUEST.read_text(encoding="utf-8"))
        response = client.post("/api/v1/routes/optimize", json=payload)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIn("routes", body)
        self.assertIn("metrics", body)


if __name__ == "__main__":
    unittest.main()
