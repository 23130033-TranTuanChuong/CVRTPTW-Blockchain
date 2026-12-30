import { FLEET_PRESETS } from '../constants';
import { clampVehicleCount, getFleetCount } from '../requestUtils';
import { TEST_CASES } from '../testCases';
import type { RoutePlanner } from '../useRoutePlanner';
import { OrderEditor } from './OrderEditor';

interface Props {
  planner: RoutePlanner;
}

export function RequestForm({ planner }: Props) {
  const {
    request,
    pickingOrderId,
    selectedCaseId,
    selectCase,
    updateRequest,
    setFleetCount,
    patchOrder,
    addOrder,
    removeOrder,
    setPickingOrderId,
  } = planner;
  const activeCase = TEST_CASES.find((item) => item.id === selectedCaseId);

  return (
    <section className="form-card" aria-labelledby="config-heading">
      <div className="section-head">
        <h2 id="config-heading">Cấu hình</h2>
      </div>

      <label className="field">
        <span>Bộ dữ liệu test</span>
        <select
          value={selectedCaseId}
          aria-describedby="case-hint"
          onChange={(event) => selectCase(event.target.value)}
        >
          {TEST_CASES.map((item) => (
            <option key={item.id} value={item.id}>{item.label}</option>
          ))}
        </select>
      </label>
      {activeCase && <p className="hint" id="case-hint">{activeCase.description}</p>}

      <label className="field">
        <span>Ngày giao dự kiến</span>
        <input
          type="date"
          value={request.plannedDate ?? ''}
          aria-describedby="traffic-hour-hint"
          onChange={(event) => updateRequest((prev) => ({ ...prev, plannedDate: event.target.value }))}
        />
      </label>
      <p className="hint" id="traffic-hour-hint">
        Khung giờ kẹt xe tự chọn theo trung vị giữa khung giờ giao của các đơn.
        Ngày giao dùng để phân biệt ngày thường và cuối tuần.
      </p>

      <label className="field">
        <span>Buffer an toàn (%)</span>
        <input
          type="number"
          min={0}
          max={50}
          step={1}
          value={request.safetyBufferPercent}
          onChange={(event) => updateRequest((prev) => ({
            ...prev,
            safetyBufferPercent: Number(event.target.value),
          }))}
        />
      </label>

      <div className="subsection">
        <h3>Đội xe</h3>
        {FLEET_PRESETS.map((preset) => {
          const count = getFleetCount(request, preset.typeId);
          return (
            <div className="fleet-row" key={preset.typeId}>
              <label className="check">
                <input
                  type="checkbox"
                  checked={count > 0}
                  onChange={(event) => setFleetCount(preset, event.target.checked ? 1 : 0)}
                />
                <span>{preset.label}</span>
              </label>
              <span className="muted">{preset.capacityKg} kg</span>
              <input
                type="number"
                aria-label={`Số lượng ${preset.label}`}
                min={1}
                max={10}
                value={count || 1}
                disabled={count === 0}
                onChange={(event) => setFleetCount(preset, clampVehicleCount(Number(event.target.value)))}
              />
            </div>
          );
        })}
      </div>

      <div className="subsection">
        <h3>Kho xuất phát</h3>
        <div className="grid2">
          <label className="field">
            <span>Vĩ độ</span>
            <input
              type="number"
              step={0.0001}
              value={request.depot.lat}
              onChange={(event) => updateRequest((prev) => ({
                ...prev,
                depot: { ...prev.depot, lat: Number(event.target.value) },
              }))}
            />
          </label>
          <label className="field">
            <span>Kinh độ</span>
            <input
              type="number"
              step={0.0001}
              value={request.depot.lng}
              onChange={(event) => updateRequest((prev) => ({
                ...prev,
                depot: { ...prev.depot, lng: Number(event.target.value) },
              }))}
            />
          </label>
        </div>
      </div>

      <div className="section-head orders-head">
        <h3>Đơn hàng ({request.orders.length})</h3>
        <button type="button" className="small-btn" onClick={addOrder}>+ Thêm đơn</button>
      </div>

      {request.orders.map((order) => (
        <OrderEditor
          key={order.orderId}
          order={order}
          picking={pickingOrderId === order.orderId}
          onPatch={(patch) => patchOrder(order.orderId, patch)}
          onRemove={() => removeOrder(order.orderId)}
          onTogglePick={() => setPickingOrderId((prev) => (prev === order.orderId ? null : order.orderId))}
        />
      ))}
    </section>
  );
}
