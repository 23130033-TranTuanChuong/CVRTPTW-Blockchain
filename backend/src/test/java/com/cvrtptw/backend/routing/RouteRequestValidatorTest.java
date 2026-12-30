package com.cvrtptw.backend.routing;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

class RouteRequestValidatorTest {

	@Test
	void acceptsCompleteRequest() {
		Map<String, Object> request = Map.of(
				"depot", Map.of("lat", 10.7769, "lng", 106.7009),
				"fleet", List.of(Map.of("typeId", "MOTO_1")),
				"orders", List.of(Map.of("orderId", "ORD-1")));

		assertDoesNotThrow(() -> RouteRequestValidator.validate(request));
	}

	@Test
	void rejectsMissingDepot() {
		Map<String, Object> request = Map.of(
				"fleet", List.of(Map.of("typeId", "MOTO_1")),
				"orders", List.of(Map.of("orderId", "ORD-1")));

		assertThrows(InvalidRouteRequestException.class, () -> RouteRequestValidator.validate(request));
	}

	@Test
	void rejectsEmptyFleetOrOrders() {
		assertThrows(InvalidRouteRequestException.class, () -> RouteRequestValidator.validate(Map.of(
				"depot", Map.of(),
				"fleet", List.of(),
				"orders", List.of(Map.of("orderId", "ORD-1")))));
		assertThrows(InvalidRouteRequestException.class, () -> RouteRequestValidator.validate(Map.of(
				"depot", Map.of(),
				"fleet", List.of(Map.of("typeId", "MOTO_1")),
				"orders", List.of())));
	}

	@Test
	void rejectsNullBody() {
		assertThrows(InvalidRouteRequestException.class, () -> RouteRequestValidator.validate(null));
	}
}
