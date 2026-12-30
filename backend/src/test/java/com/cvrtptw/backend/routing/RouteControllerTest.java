package com.cvrtptw.backend.routing;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.RestClient;

class RouteControllerTest {

	@Test
	void rejectsInvalidBodyBeforeCallingAiService() {
		RouteController controller = new RouteController(new AiRouteService(RestClient.builder().build()));

		assertThrows(InvalidRouteRequestException.class, () -> controller.optimize(Map.of()));
	}

	@Test
	void forwardsValidRequestToAiService() {
		AiRouteService service = new AiRouteService(RestClient.builder().build()) {
			@Override
			public ResponseEntity<String> optimize(Map<String, Object> request) {
				return ResponseEntity.ok("{\"routes\":[]}");
			}
		};
		RouteController controller = new RouteController(service);
		Map<String, Object> request = Map.of(
				"depot", Map.of("lat", 10.7769, "lng", 106.7009),
				"fleet", List.of(Map.of("typeId", "MOTO_1")),
				"orders", List.of(Map.of("orderId", "ORD-1")));

		ResponseEntity<String> response = controller.optimize(request);

		assertEquals(200, response.getStatusCode().value());
		assertEquals("{\"routes\":[]}", response.getBody());
	}
}
