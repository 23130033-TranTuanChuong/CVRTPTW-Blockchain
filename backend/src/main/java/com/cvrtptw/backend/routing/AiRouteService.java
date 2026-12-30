package com.cvrtptw.backend.routing;

import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

@Service
public class AiRouteService {

	private static final String OPTIMIZE_PATH = "/api/v1/routes/optimize";
	private static final String AI_UNAVAILABLE_BODY =
			"{\"error\":{\"code\":\"AI_SERVICE_UNAVAILABLE\",\"message\":\"AI service is unavailable\"}}";

	private final RestClient restClient;

	public AiRouteService(RestClient aiRestClient) {
		this.restClient = aiRestClient;
	}

	public ResponseEntity<String> optimize(Map<String, Object> request) {
		try {
			ResponseEntity<String> response = restClient.post()
					.uri(OPTIMIZE_PATH)
					.contentType(MediaType.APPLICATION_JSON)
					.accept(MediaType.APPLICATION_JSON)
					.body(request)
					.retrieve()
					.toEntity(String.class);
			return ResponseEntity.status(response.getStatusCode())
					.contentType(MediaType.APPLICATION_JSON)
					.body(response.getBody());
		} catch (RestClientResponseException ex) {
			return ResponseEntity.status(ex.getStatusCode())
					.contentType(MediaType.APPLICATION_JSON)
					.body(ex.getResponseBodyAsString());
		} catch (ResourceAccessException ex) {
			return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
					.contentType(MediaType.APPLICATION_JSON)
					.body(AI_UNAVAILABLE_BODY);
		} catch (RestClientException ex) {
			return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
					.contentType(MediaType.APPLICATION_JSON)
					.body("{\"error\":{\"code\":\"AI_SERVICE_ERROR\",\"message\":\"AI service request failed\"}}");
		}
	}
}
