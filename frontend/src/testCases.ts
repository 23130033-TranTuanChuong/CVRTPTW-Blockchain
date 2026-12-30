import easyCase from './sampleCases/01_easy.json';
import mediumCase from './sampleCases/02_medium.json';
import hardCase from './sampleCases/03_hard.json';
import stressCase from './sampleCases/04_stress.json';
import { SAMPLE_REQUEST } from './sampleRequest';
import type { RouteRequest } from './types';

export interface TestCase {
  id: string;
  label: string;
  description: string;
  request: RouteRequest;
}

export const TEST_CASES: TestCase[] = [
  {
    id: 'default',
    label: 'Mặc định (6 đơn)',
    description: 'Bộ mẫu hiện tại: 6 đơn, 2 xe máy + 1 van.',
    request: SAMPLE_REQUEST,
  },
  {
    id: 'easy',
    label: 'Dễ (2 đơn)',
    description: '2 đơn, 1 xe máy, khung giờ rộng.',
    request: easyCase as RouteRequest,
  },
  {
    id: 'medium',
    label: 'Trung bình (5 đơn)',
    description: '5 đơn, 1 xe máy + 1 van, có đơn nặng.',
    request: mediumCase as RouteRequest,
  },
  {
    id: 'hard',
    label: 'Khó (10 đơn)',
    description: '10 đơn, 2 xe máy + 1 van, khung giờ hẹp hơn.',
    request: hardCase as RouteRequest,
  },
  {
    id: 'stress',
    label: 'Stress (16 đơn)',
    description: '16 đơn, 2 xe máy + 2 van, nhiều khung giờ chồng lấn.',
    request: stressCase as RouteRequest,
  },
];

export function cloneRequest(request: RouteRequest): RouteRequest {
  return JSON.parse(JSON.stringify(request)) as RouteRequest;
}
