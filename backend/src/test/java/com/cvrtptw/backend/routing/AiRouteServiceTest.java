package com.cvrtptw.backend.routing;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.web.client.RestClient;

import com.sun.net.httpserver.HttpServer;

class AiRouteServiceTest {

	private HttpServer server;
	private int port;

	@BeforeEach
	void startServer() throws IOException {
		server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
		server.start();
		port = server.getAddress().getPort();
	}

	@AfterEach
	void stopServer() {
		server.stop(0);
	}

	private AiRouteService serviceFor(int targetPort) {
		return new AiRouteService(RestClient.builder()
				.baseUrl("http://127.0.0.1:" + targetPort)
				.build());
	}

	private void respond(int status, String body) {
		server.createContext("/api/v1/routes/optimize", exchange -> {
			byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
			exchange.getResponseHeaders().set("Content-Type", "application/json");
			exchange.sendResponseHeaders(status, bytes.length);
			exchange.getResponseBody().write(bytes);
			exchange.close();
		});
	}

	@Test
	void forwardsRequestAndReturnsAiResponse() {
		respond(200, "{\"solver\":\"OR_TOOLS_HVRPTW\",\"routes\":[]}");
		AiRouteService service = serviceFor(port);

		ResponseEntity<String> response = service.optimize(Map.of(
				"depot", Map.of("lat", 10.7769, "lng", 106.7009),
				"fleet", List.of(Map.of("typeId", "MOTO_1")),
				"orders", List.of(Map.of("orderId", "ORD-1"))));

		assertEquals(200, response.getStatusCode().value());
		assertEquals("{\"solver\":\"OR_TOOLS_HVRPTW\",\"routes\":[]}", response.getBody());
	}

	@Test
	void passesThroughAiErrorStatusAndBody() {
		respond(422, "{\"detail\":\"invalid order\"}");
		AiRouteService service = serviceFor(port);

		ResponseEntity<String> response = service.optimize(Map.of(
				"depot", Map.of(),
				"fleet", List.of(Map.of("typeId", "MOTO_1")),
				"orders", List.of(Map.of("orderId", "ORD-1"))));

		assertEquals(422, response.getStatusCode().value());
		assertEquals("{\"detail\":\"invalid order\"}", response.getBody());
	}

	@Test
	void returnsServiceUnavailableWhenAiServiceIsDown() throws IOException {
		int closedPort;
		try (ServerSocket socket = new ServerSocket(0)) {
			closedPort = socket.getLocalPort();
		}
		AiRouteService service = serviceFor(closedPort);

		ResponseEntity<String> response = service.optimize(Map.of(
				"depot", Map.of(),
				"fleet", List.of(Map.of("typeId", "MOTO_1")),
				"orders", List.of(Map.of("orderId", "ORD-1"))));

		assertEquals(503, response.getStatusCode().value());
		assertTrue(response.getBody().contains("AI_SERVICE_UNAVAILABLE"));
	}
}
