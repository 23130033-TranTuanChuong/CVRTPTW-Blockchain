import type { RouteRequest } from './types';

function localDateString(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export const SAMPLE_REQUEST: RouteRequest = {
  scenarioSlot: 'AUTO',
  plannedDate: localDateString(new Date()),
  safetyBufferPercent: 5,
  depot: {
    lat: 10.7769,
    lng: 106.7009,
    windowStart: '07:00',
    windowEnd: '20:00',
  },
  fleet: [
    { typeId: 'MOTO_1', category: 'MOTORBIKE', capacityKg: 30, fixedCost: 50000, costPerKm: 3000, count: 2 },
    { typeId: 'VAN_1', category: 'VAN', capacityKg: 500, fixedCost: 250000, costPerKm: 8500, count: 1 },
  ],
  orders: [
    { orderId: 'ORD-2026-0001', lat: 10.7901, lng: 106.6822, weightKg: 12, windowStart: '08:30', windowEnd: '10:00', serviceMinutes: 10 },
    { orderId: 'ORD-2026-0002', lat: 10.7620, lng: 106.7085, weightKg: 18, windowStart: '08:00', windowEnd: '09:30', serviceMinutes: 8 },
    { orderId: 'ORD-2026-0003', lat: 10.7505, lng: 106.6500, weightKg: 20, windowStart: '09:00', windowEnd: '11:00', serviceMinutes: 5 },
    { orderId: 'ORD-2026-0004', lat: 10.8015, lng: 106.7350, weightKg: 15, windowStart: '08:15', windowEnd: '10:30', serviceMinutes: 7 },
    { orderId: 'ORD-2026-0005', lat: 10.7420, lng: 106.7200, weightKg: 10, windowStart: '09:30', windowEnd: '11:30', serviceMinutes: 6 },
    { orderId: 'ORD-2026-0006', lat: 10.7850, lng: 106.7600, weightKg: 120, windowStart: '08:00', windowEnd: '11:00', serviceMinutes: 15 },
  ],
};
