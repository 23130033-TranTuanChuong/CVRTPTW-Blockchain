import { RequestForm } from './components/RequestForm';
import { ResultPanel } from './components/ResultPanel';
import { RouteMap } from './RouteMap';
import { useRoutePlanner } from './useRoutePlanner';

export default function App() {
  const planner = useRoutePlanner();
  const { request, response, loading, error, pickingOrderId, orderById } = planner;

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>CVRPTW Route Planner</h1>
          <p>OSRM + XGBoost traffic prediction + OR-Tools, TP.HCM</p>
        </div>
        <button type="button" onClick={planner.optimize} disabled={loading}>
          {loading ? 'Đang tối ưu...' : 'Tối ưu tuyến'}
        </button>
      </header>

      {error && <div className="error" role="alert">Lỗi: {error}</div>}

      <main className="layout">
        <aside className="panel">
          <RequestForm planner={planner} />
          <ResultPanel
            request={request}
            response={response}
            loading={loading}
            orderById={orderById}
            vehicleCount={planner.vehicleCount}
          />
        </aside>

        <section className="map-wrap" aria-label="Bản đồ lộ trình giao hàng">
          {pickingOrderId && (
            <div className="pick-banner" role="status">
              Bấm trên bản đồ để chọn vị trí cho <b>{pickingOrderId}</b>
              <button type="button" onClick={() => planner.setPickingOrderId(null)}>Hủy</button>
            </div>
          )}
          <RouteMap
            depot={request.depot}
            orders={request.orders}
            routes={response?.routes ?? []}
            orderById={orderById}
            picking={Boolean(pickingOrderId)}
            onMapClick={planner.handleMapClick}
          />
        </section>
      </main>
    </div>
  );
}
