package com.cvrtptw.backend.routing;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/routes")
public class RouteController {

	private final AiRouteService aiRouteService;

	public RouteController(AiRouteService aiRouteService) {
		this.aiRouteService = aiRouteService;
	}

	@PostMapping("/optimize")
	public ResponseEntity<String> optimize(@RequestBody(required = false) Map<String, Object> request) {
		RouteRequestValidator.validate(request);
		return aiRouteService.optimize(request);
	}
}
