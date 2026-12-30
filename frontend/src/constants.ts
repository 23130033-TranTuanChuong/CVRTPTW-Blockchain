export const ROUTE_COLORS = ['#0f766e', '#2563eb', '#b45309', '#7c3aed', '#be123c', '#4d7c0f'];

export const METRIC_LABELS: Record<string, string> = {
  vehiclesUsed: 'Xe sử dụng',
  totalTravelMinutes: 'Tổng thời gian chạy (phút)',
  totalWaitMinutes: 'Tổng thời gian chờ (phút)',
  lateOrders: 'Đơn trễ hạn',
  unassignedOrders: 'Đơn chưa xếp',
  averageCongestionRatio: 'Hệ số kẹt xe TB',
  trafficHourLabel: 'Giờ dự đoán kẹt xe',
  scenarioDayOfWeek: 'Ngày giao',
  safetyBufferPercent: 'Buffer an toàn (%)',
  refinementIterations: 'Số vòng tinh chỉnh',
  matrixBackend: 'Nguồn ma trận',
};

export const DAY_LABELS = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

export interface FleetPreset {
  typeId: string;
  category: string;
  label: string;
  capacityKg: number;
  fixedCost: number;
  costPerKm: number;
}

export const FLEET_PRESETS: FleetPreset[] = [
  { typeId: 'MOTO_1', category: 'MOTORBIKE', label: 'Xe máy', capacityKg: 30, fixedCost: 50000, costPerKm: 3000 },
  { typeId: 'VAN_1', category: 'VAN', label: 'Xe van', capacityKg: 500, fixedCost: 250000, costPerKm: 8500 },
];
