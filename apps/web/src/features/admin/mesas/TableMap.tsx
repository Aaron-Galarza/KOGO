'use client';

import { useRef, useState, type PointerEvent } from 'react';
import { Minus, Plus, RotateCcw } from 'lucide-react';
import type { Furniture } from '@/services/tables.service';
import { PLAN_SIZE, seatPositions, STATUS_LABEL } from './model';

type Gesture = {
  kind: 'pan' | 'item';
  id?: string;
  pointerX: number;
  pointerY: number;
  startX: number;
  startY: number;
};

interface TableMapProps {
  zoneName: string;
  items: Furniture[];
  editing: boolean;
  selectedId: string;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  isSelectable?: (item: Furniture) => boolean;
}

export function TableMap({
  zoneName,
  items,
  editing,
  selectedId,
  onSelect,
  onMove,
  isSelectable,
}: TableMapProps) {
  const [zoom, setZoom] = useState(0.7);
  const [pan, setPan] = useState({ x: 36, y: 36 });
  const gesture = useRef<Gesture | null>(null);

  const startGesture = (
    event: PointerEvent,
    kind: Gesture['kind'],
    item?: Furniture,
  ) => {
    event.stopPropagation();
    if (kind === 'pan') event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      kind,
      id: item?._id,
      pointerX: event.clientX,
      pointerY: event.clientY,
      startX: item?.x ?? pan.x,
      startY: item?.y ?? pan.y,
    };
    if (item) onSelect(item._id);
  };

  const moveGesture = (event: PointerEvent) => {
    const current = gesture.current;
    if (!current) return;
    const dx = event.clientX - current.pointerX;
    const dy = event.clientY - current.pointerY;
    if (current.kind === 'pan') {
      setPan({ x: current.startX + dx, y: current.startY + dy });
      return;
    }
    const item = items.find((entry) => entry._id === current.id);
    if (!item) return;
    onMove(
      item._id,
      Math.max(
        0,
        Math.min(
          PLAN_SIZE - item.width,
          Math.round(current.startX + dx / zoom),
        ),
      ),
      Math.max(
        0,
        Math.min(
          PLAN_SIZE - item.height,
          Math.round(current.startY + dy / zoom),
        ),
      ),
    );
  };

  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs text-[#817970]">Plano de {zoneName}</span>
        <div className="flex gap-1">
          <button
            type="button"
            aria-label="Alejar"
            onClick={() =>
              setZoom((value) => Math.max(0.3, +(value - 0.1).toFixed(2)))
            }
            className="rounded-lg border p-2"
          >
            <Minus size={15} />
          </button>
          <button
            type="button"
            aria-label="Restablecer vista"
            onClick={() => {
              setZoom(0.7);
              setPan({ x: 36, y: 36 });
            }}
            className="rounded-lg border p-2"
          >
            <RotateCcw size={15} />
          </button>
          <button
            type="button"
            aria-label="Acercar"
            onClick={() =>
              setZoom((value) => Math.min(2, +(value + 0.1).toFixed(2)))
            }
            className="rounded-lg border p-2"
          >
            <Plus size={15} />
          </button>
        </div>
      </div>
      <div
        onPointerDown={(event) => startGesture(event, 'pan')}
        onPointerMove={moveGesture}
        onPointerUp={() => {
          gesture.current = null;
        }}
        onPointerCancel={() => {
          gesture.current = null;
        }}
        className="relative mx-auto aspect-square max-w-[720px] w-full overflow-hidden rounded-2xl border border-[#e6d9ca] bg-[#fbf8f3] touch-none cursor-grab"
        style={{ userSelect: 'none' }}
      >
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{
            width: PLAN_SIZE,
            height: PLAN_SIZE,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            backgroundImage:
              'linear-gradient(#e9e0d5 1px, transparent 1px), linear-gradient(90deg, #e9e0d5 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        >
          {items.map((item) => (
            <div
              key={item._id}
              className="absolute"
              style={{
                left: item.x,
                top: item.y,
                width: item.width,
                height: item.height,
                transform: `rotate(${item.rotation}deg)`,
              }}
            >
              {seatPositions(item).map((seat, index) => (
                <span
                  key={index}
                  aria-hidden="true"
                  className="pointer-events-none absolute z-0 h-3 w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-[5px] border border-stone-400 bg-stone-200 shadow-sm"
                  style={{ left: seat.left, top: seat.top }}
                />
              ))}
              <button
                type="button"
                disabled={!editing && isSelectable ? !isSelectable(item) : false}
                title={`${item.name} · ${item.capacity} lugares`}
                onPointerDown={(event) => {
                  if (editing) startGesture(event, 'item', item);
                  else event.stopPropagation();
                }}
                onClick={() => onSelect(item._id)}
                className={`relative z-10 flex h-full w-full flex-col items-center justify-center border-2 p-1 text-center text-xs font-bold shadow-md transition-colors ${item.unavailable ? 'border-gray-500 bg-gray-300 text-gray-700' : item.status === 'reserved' ? 'border-blue-600 bg-blue-100 text-blue-900' : item.status === 'occupied' ? 'border-orange-600 bg-orange-200 text-orange-900' : 'border-emerald-600 bg-emerald-100 text-emerald-900'} ${selectedId === item._id ? 'ring-4 ring-[#D95A2B]/35' : ''}`}
                style={{
                  borderRadius: item.shape === 'circle' ? '50%' : 14,
                  touchAction: 'none',
                }}
              >
                <span>{item.name}</span>
                <small className="font-medium">
                  {item.capacity} lugares ·{' '}
                  {item.activeOrders
                    ? `${item.activeOrders} pedido(s)`
                    : STATUS_LABEL[item.status]}
                </small>
              </button>
            </div>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs text-[#817970]">
        Arrastrá el fondo para desplazarte. La rueda desplaza la página; usá los
        controles para el zoom.
      </p>
    </div>
  );
}
