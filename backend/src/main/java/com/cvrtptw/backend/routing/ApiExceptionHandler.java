package com.cvrtptw.backend.routing;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class ApiExceptionHandler {

	@ExceptionHandler(InvalidRouteRequestException.class)
	public ResponseEntity<Map<String, Object>> handleInvalidRequest(InvalidRouteRequestException ex) {
		return ResponseEntity.badRequest().body(Map.of(
				"error", Map.of(
						"code", "VALIDATION_ERROR",
						"message", ex.getMessage())));
	}
}
