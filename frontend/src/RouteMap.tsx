import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ROUTE_COLORS } from './constants';
import type { Depot, Order, RoutePlan } from './types';

interface Props {
  depot: Depot;
  orders: Order[];
  routes: RoutePlan[];
  orderById: Map<string, Order>;
  picking?: boolean;
  onMapClick?: (lat: number, lng: number) => void;
}

function badgeIcon(label: string, background: string) {
  return L.divIcon({
    className: '',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -14],
    html: `<div style="width:26px;height:26px;border-radius:50%;background:${background};color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font:700 12px/1 Arial,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,.35)">${label}</div>`,
  });
}

export function RouteMap({ depot, orders, routes, orderById, picking = false, onMapClick }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const onMapClickRef = useRef(onMapClick);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);

  useEffect(() => {
    if (!containerRef.current) return;
    const map = L.map(containerRef.current).setView([depot.lat, depot.lng], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
    map.on('click', (event: L.LeafletMouseEvent) => {
      onMapClickRef.current?.(event.latlng.lat, event.latlng.lng);
    });
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    const bounds = L.latLngBounds([]);

    const stopMeta = new Map<string, { color: string; step: number; vehicleId: string; arrival: string }>();
    routes.forEach((route, routeIndex) => {
      const color = ROUTE_COLORS[routeIndex % ROUTE_COLORS.length];
      route.stops.forEach((orderId, stopIndex) => {
        stopMeta.set(orderId, {
          color,
          step: stopIndex + 1,
          vehicleId: route.vehicleId,
          arrival: route.estimatedArrival[orderId] ?? '',
        });
      });

      const straightLine = [
        [depot.lat, depot.lng] as [number, number],
        ...route.stops.map((id) => {
          const order = orderById.get(id);
          return [order?.lat ?? depot.lat, order?.lng ?? depot.lng] as [number, number];
        }),
        [depot.lat, depot.lng] as [number, number],
      ];
      const line = route.geometry && route.geometry.length > 1
        ? route.geometry.map(([lat, lng]) => [lat, lng] as [number, number])
        : straightLine;
      line.forEach((point) => bounds.extend(point));

      L.polyline(line, {
        color,
        weight: 5,
        opacity: 0.85,
        dashArray: route.timeWindowViolation ? '8 6' : undefined,
      })
        .bindTooltip(`${route.vehicleId}: ${route.stops.length} điểm dừng`)
        .addTo(layer);
    });

    const depotPoint: [number, number] = [depot.lat, depot.lng];
    bounds.extend(depotPoint);
    L.marker(depotPoint, { icon: badgeIcon('K', '#dc2626') })
      .bindPopup(`<b>Kho xuất phát</b><br/>${depot.windowStart} - ${depot.windowEnd}`)
      .addTo(layer);

    orders.forEach((order, index) => {
      bounds.extend([order.lat, order.lng]);
      const meta = stopMeta.get(order.orderId);
      const popup = meta
        ? `<b>${order.orderId}</b><br/>Xe: ${meta.vehicleId} - điểm ${meta.step}<br/>Đến dự kiến: <b>${meta.arrival}</b><br/>Khung giờ: ${order.windowStart} - ${order.windowEnd}<br/>Khối lượng: ${order.weightKg} kg`
        : `<b>${order.orderId}</b><br/>Chưa xếp tuyến<br/>Khung giờ: ${order.windowStart} - ${order.windowEnd}<br/>Khối lượng: ${order.weightKg} kg<br/>Tọa độ: ${order.lat.toFixed(5)}, ${order.lng.toFixed(5)}`;
      L.marker([order.lat, order.lng], {
        icon: badgeIcon(meta ? String(meta.step) : String(index + 1), meta?.color ?? '#6b7280'),
      })
        .bindPopup(popup)
        .addTo(layer);
    });

    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 14 });
    }
  }, [depot, orders, routes, orderById]);

  return (
    <div
      ref={containerRef}
      className={picking ? 'map picking' : 'map'}
      aria-label="Bản đồ lộ trình giao hàng"
    />
  );
}
