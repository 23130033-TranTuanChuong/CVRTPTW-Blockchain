import { useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { requestRoutePlan } from './api';
import type { FleetPreset } from './constants';
import { getFleetCount, nextOrderId, toVehicle, validateRequest } from './requestUtils';
import { SAMPLE_REQUEST } from './sampleRequest';
import { TEST_CASES, cloneRequest } from './testCases';
import type { Order, RouteRequest, RouteResponse, VehicleType } from './types';

export interface RoutePlanner {
  request: RouteRequest;
  response: RouteResponse | null;
  loading: boolean;
  error: string | null;
  pickingOrderId: string | null;
  selectedCaseId: string;
  orderById: Map<string, Order>;
  vehicleCount: number;
  selectCase: (caseId: string) => void;
  updateRequest: (updater: (prev: RouteRequest) => RouteRequest) => void;
  setFleetCount: (preset: FleetPreset, count: number) => void;
  patchOrder: (orderId: string, patch: Partial<Order>) => void;
  addOrder: () => void;
  removeOrder: (orderId: string) => void;
  setPickingOrderId: Dispatch<SetStateAction<string | null>>;
  handleMapClick: (lat: number, lng: number) => void;
  optimize: () => Promise<void>;
}

export function useRoutePlanner(): RoutePlanner {
  const [request, setRequest] = useState<RouteRequest>(SAMPLE_REQUEST);
  const [response, setResponse] = useState<RouteResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickingOrderId, setPickingOrderId] = useState<string | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState('default');

  const orderById = useMemo(
    () => new Map(request.orders.map((order) => [order.orderId, order])),
    [request.orders],
  );
  const vehicleCount = request.fleet.reduce((sum, item) => sum + (item.count ?? 1), 0);

  function updateRequest(updater: (prev: RouteRequest) => RouteRequest) {
    setRequest(updater);
    setResponse(null);
    setError(null);
  }

  function selectCase(caseId: string) {
    const testCase = TEST_CASES.find((item) => item.id === caseId);
    if (!testCase) return;
    setSelectedCaseId(caseId);
    setRequest(cloneRequest(testCase.request));
    setResponse(null);
    setError(null);
    setPickingOrderId(null);
  }

  function setFleetCount(preset: FleetPreset, count: number) {
    updateRequest((prev) => {
      const exists = getFleetCount(prev, preset.typeId) > 0;
      let fleet: VehicleType[];
      if (count <= 0) {
        fleet = prev.fleet.filter((item) => item.typeId !== preset.typeId);
      } else if (exists) {
        fleet = prev.fleet.map((item) => (item.typeId === preset.typeId ? { ...item, count } : item));
      } else {
        fleet = [...prev.fleet, toVehicle(preset, count)];
      }
      return { ...prev, fleet };
    });
  }

  function patchOrder(orderId: string, patch: Partial<Order>) {
    updateRequest((prev) => ({
      ...prev,
      orders: prev.orders.map((order) => (order.orderId === orderId ? { ...order, ...patch } : order)),
    }));
  }

  function addOrder() {
    updateRequest((prev) => ({
      ...prev,
      orders: [
        ...prev.orders,
        {
          orderId: nextOrderId(prev.orders),
          lat: prev.depot.lat,
          lng: prev.depot.lng,
          weightKg: 10,
          windowStart: '08:00',
          windowEnd: '12:00',
          serviceMinutes: 5,
        },
      ],
    }));
  }

  function removeOrder(orderId: string) {
    if (pickingOrderId === orderId) setPickingOrderId(null);
    updateRequest((prev) => ({
      ...prev,
      orders: prev.orders.filter((order) => order.orderId !== orderId),
    }));
  }

  function handleMapClick(lat: number, lng: number) {
    if (!pickingOrderId) return;
    patchOrder(pickingOrderId, { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
    setPickingOrderId(null);
  }

  async function optimize() {
    const validationError = validateRequest(request);
    if (validationError) {
      setError(validationError);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setResponse(await requestRoutePlan(request));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return {
    request,
    response,
    loading,
    error,
    pickingOrderId,
    selectedCaseId,
    orderById,
    vehicleCount,
    selectCase,
    updateRequest,
    setFleetCount,
    patchOrder,
    addOrder,
    removeOrder,
    setPickingOrderId,
    handleMapClick,
    optimize,
  };
}
