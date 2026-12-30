package com.cvrtptw.backend.routing;

import java.util.List;
import java.util.Map;

public final class RouteRequestValidator {

	private RouteRequestValidator() {
	}

	public static void validate(Map<String, Object> request) {
		if (request == null) {
			throw new InvalidRouteRequestException("Request body is required");
		}
		if (!(request.get("depot") instanceof Map<?, ?>)) {
			throw new InvalidRouteRequestException("depot is required");
		}
		if (!(request.get("fleet") instanceof List<?> fleet) || fleet.isEmpty()) {
			throw new InvalidRouteRequestException("fleet must contain at least one vehicle type");
		}
		if (!(request.get("orders") instanceof List<?> orders) || orders.isEmpty()) {
			throw new InvalidRouteRequestException("orders must contain at least one order");
		}
	}
}
