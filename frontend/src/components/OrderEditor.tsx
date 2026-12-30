import type { Order } from '../types';

interface Props {
  order: Order;
  picking: boolean;
  onPatch: (patch: Partial<Order>) => void;
  onRemove: () => void;
  onTogglePick: () => void;
}

export function OrderEditor({ order, picking, onPatch, onRemove, onTogglePick }: Props) {
  return (
    <div className={`order-editor ${picking ? 'active' : ''}`}>
      <div className="order-title">
        <strong>{order.orderId}</strong>
        <button
          type="button"
          className="link-btn"
          aria-label={`Xóa ${order.orderId}`}
          onClick={onRemove}
        >
          Xóa
        </button>
      </div>
      <div className="grid2">
        <label className="field">
          <span>Vĩ độ</span>
          <input
            type="number"
            step={0.0001}
            value={order.lat}
            onChange={(event) => onPatch({ lat: Number(event.target.value) })}
          />
        </label>
        <label className="field">
          <span>Kinh độ</span>
          <input
            type="number"
            step={0.0001}
            value={order.lng}
            onChange={(event) => onPatch({ lng: Number(event.target.value) })}
          />
        </label>
        <label className="field">
          <span>Khối lượng (kg)</span>
          <input
            type="number"
            min={0.1}
            step={1}
            value={order.weightKg}
            onChange={(event) => onPatch({ weightKg: Number(event.target.value) })}
          />
        </label>
        <label className="field">
          <span>Phục vụ (phút)</span>
          <input
            type="number"
            min={0}
            step={1}
            value={order.serviceMinutes}
            onChange={(event) => onPatch({ serviceMinutes: Number(event.target.value) })}
          />
        </label>
        <label className="field">
          <span>Mở cửa</span>
          <input
            type="time"
            value={order.windowStart}
            onChange={(event) => onPatch({ windowStart: event.target.value })}
          />
        </label>
        <label className="field">
          <span>Đóng cửa</span>
          <input
            type="time"
            value={order.windowEnd}
            onChange={(event) => onPatch({ windowEnd: event.target.value })}
          />
        </label>
      </div>
      <button
        type="button"
        className={picking ? 'pick-btn active' : 'pick-btn'}
        aria-pressed={picking}
        onClick={onTogglePick}
      >
        {picking ? 'Bấm trên bản đồ để chọn...' : 'Chọn vị trí trên bản đồ'}
      </button>
    </div>
  );
}
