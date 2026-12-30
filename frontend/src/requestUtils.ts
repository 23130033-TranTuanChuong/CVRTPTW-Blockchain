import type { FleetPreset } from './constants';
import type { Order, RouteRequest, VehicleType } from './types';

export const MAX_VEHICLES_PER_TYPE = 10;

export function toVehicle(preset: FleetPreset, count: number): VehicleType {
  return {
    typeId: preset.typeId,
    category: preset.category,
    capacityKg: preset.capacityKg,
    fixedCost: preset.fixedCost,
    costPerKm: preset.costPerKm,
    count,
  };
}

export function getFleetCount(request: RouteRequest, typeId: string): number {
  return request.fleet.find((item) => item.typeId === typeId)?.count ?? 0;
}

export function clampVehicleCount(value: number): number {
  return Math.max(1, Math.min(MAX_VEHICLES_PER_TYPE, value || 1));
}

export function nextOrderId(orders: Order[]): string {
  const maxNumber = orders.reduce((max, order) => {
    const match = order.orderId.match(/(\d+)$/);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `ORD-2026-${String(maxNumber + 1).padStart(4, '0')}`;
}

export function validateRequest(request: RouteRequest): string | null {
  if (request.fleet.length === 0) return 'Chọn ít nhất một loại xe.';
  if (request.orders.length === 0) return 'Thêm ít nhất một đơn hàng.';
  if (!Number.isFinite(request.depot.lat) || request.depot.lat < -90 || request.depot.lat > 90) {
    return 'Vĩ độ kho không hợp lệ.';
  }
  if (!Number.isFinite(request.depot.lng) || request.depot.lng < -180 || request.depot.lng > 180) {
    return 'Kinh độ kho không hợp lệ.';
  }
  for (const order of request.orders) {
    if (!Number.isFinite(order.lat) || order.lat < -90 || order.lat > 90) {
      return `${order.orderId}: vĩ độ không hợp lệ.`;
    }
    if (!Number.isFinite(order.lng) || order.lng < -180 || order.lng > 180) {
      return `${order.orderId}: kinh độ không hợp lệ.`;
    }
    if (!Number.isFinite(order.weightKg) || order.weightKg <= 0) {
      return `${order.orderId}: khối lượng phải lớn hơn 0 kg.`;
    }
  }
  return null;
}
