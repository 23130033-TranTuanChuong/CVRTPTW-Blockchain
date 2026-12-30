import type { RouteRequest, RouteResponse } from './types';

export async function requestRoutePlan(request: RouteRequest): Promise<RouteResponse> {
  const response = await fetch('/api/v1/routes/optimize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    throw new Error(`${response.status} ${await response.text()}`);
  }
  return response.json();
}
