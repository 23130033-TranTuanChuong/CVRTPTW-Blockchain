import { DAY_LABELS, METRIC_LABELS, ROUTE_COLORS } from '../constants';
import type { Order, RouteRequest, RouteResponse } from '../types';

interface Props {
  request: RouteRequest;
  response: RouteResponse | null;
  loading: boolean;
  orderById: Map<string, Order>;
  vehicleCount: number;
}

function formatMetric(key: string, response: RouteResponse): string {
  const value = response.metrics[key];
  if (key === 'vehiclesUsed') {
    return `${value ?? 0}/${response.metrics.vehiclesAvailable ?? 0}`;
  }
  if (key === 'scenarioDayOfWeek') {
    return DAY_LABELS[Number(value)] ?? '-';
  }
  return String(value ?? '-');
}

export function ResultPanel({ request, response, loading, orderById, vehicleCount }: Props) {
  if (!response && !loading) {
    return (
      <div className="empty" role="status">
        <h2>Chưa có lộ trình</h2>
        <p>
          Bấm <b>Tối ưu tuyến</b> để gửi {request.orders.length} đơn hàng và {vehicleCount} xe tới AI service.
        </p>
        <p>Ngày giao: {request.plannedDate || 'hôm nay'} | Buffer: {request.safetyBufferPercent}%</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="empty" role="status" aria-live="polite">
        Đang gọi OSRM, model kẹt xe và OR-Tools...
      </div>
    );
  }

  if (!response) return null;

  return (
    <>
      <h2 className="result-title">Kết quả tối ưu</h2>
      <section className="metrics" aria-label="Tổng quan kết quả">
        {Object.entries(METRIC_LABELS).map(([key, label]) => (
          <div className="metric" key={key}>
            <span>{label}</span>
            <strong>{formatMetric(key, response)}</strong>
          </div>
        ))}
      </section>

      <section className="routes" aria-label="Các tuyến xe">
        {response.routes.map((route, index) => {
          const color = ROUTE_COLORS[index % ROUTE_COLORS.length];
          return (
            <article className="route-card" key={route.vehicleId}>
              <div className="route-head">
                <span className="dot" style={{ background: color }} />
                <h3>{route.vehicleId}</h3>
                <span className={route.timeWindowViolation ? 'badge bad' : 'badge ok'}>
                  {route.timeWindowViolation ? 'Trễ hạn' : 'Đúng giờ'}
                </span>
              </div>
              <p className="route-meta">
                {route.stops.length} điểm dừng | Chờ {route.waitMinutes} phút
              </p>
              <ol className="stops">
                {route.stops.map((orderId) => {
                  const order = orderById.get(orderId);
                  return (
                    <li key={orderId} style={{ borderColor: color }}>
                      <div>
                        <strong>{orderId}</strong>
                        <span>
                          {order?.windowStart} - {order?.windowEnd} | {order?.weightKg} kg
                        </span>
                      </div>
                      <time>{route.estimatedArrival[orderId] ?? '-'}</time>
                    </li>
                  );
                })}
              </ol>
            </article>
          );
        })}

        {response.unassignedOrders.length > 0 && (
          <article className="route-card unassigned">
            <div className="route-head">
              <span className="dot" style={{ background: '#6b7280' }} />
              <h3>Chưa xếp tuyến</h3>
            </div>
            <p>{response.unassignedOrders.join(', ')}</p>
          </article>
        )}
      </section>

      {response.warnings.length > 0 && (
        <section className="warnings" role="status">
          {response.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </section>
      )}
    </>
  );
}
