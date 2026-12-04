'use client';

import { Trash2, X } from 'lucide-react';
import type { Furniture, FurnitureKind } from '@/services/tables.service';
import { KIND_LABEL } from './model';

const field =
  'mt-1 w-full rounded-lg border border-[#e8ded2] bg-white px-3 py-2 text-sm focus:border-[#D95A2B] focus:outline-none';

interface FurnitureEditorProps {
  item: Furniture | undefined;
  onChange: (id: string, change: Partial<Furniture>) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}

export function FurnitureEditor({
  item,
  onChange,
  onRemove,
  onClose,
}: FurnitureEditorProps) {
  if (!item)
    return (
      <p className="text-sm text-[#817970]">
        Seleccioná una mesa o barra para editar sus propiedades.
      </p>
    );
  const change = (value: Partial<Furniture>) => onChange(item._id, value);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <b>Editar {KIND_LABEL[item.kind].toLowerCase()}</b>
        <button type="button" aria-label="Cerrar selección" onClick={onClose}>
          <X size={16} />
        </button>
      </div>
      <label className="block text-xs font-semibold">
        Nombre
        <input
          className={field}
          value={item.name}
          maxLength={80}
          onChange={(event) => change({ name: event.target.value })}
        />
      </label>
      <label className="block text-xs font-semibold">
        Identificador
        <input
          className={field}
          value={item.code}
          maxLength={32}
          onChange={(event) => change({ code: event.target.value })}
        />
      </label>
      <label className="block text-xs font-semibold">
        Tipo
        <select
          className={field}
          value={item.kind}
          onChange={(event) => {
            const kind = event.target.value as FurnitureKind;
            change({ kind, shape: kind === 'bar' ? 'rectangle' : 'square' });
          }}
        >
          <option value="table">Mesa</option>
          <option value="bar">Barra</option>
        </select>
      </label>
      <label className="block text-xs font-semibold">
        Capacidad
        <input
          type="number"
          min={1}
          max={100}
          className={field}
          value={item.capacity}
          onChange={(event) => change({ capacity: Number(event.target.value) })}
        />
      </label>
      <label className="flex items-center gap-2 text-xs font-semibold">
        <input
          type="checkbox"
          checked={item.unavailable}
          disabled={item.activeOrders > 0}
          onChange={(event) => change({ unavailable: event.target.checked })}
        />{' '}
        No disponible
      </label>
      {item.activeOrders > 0 && (
        <p className="text-xs text-[#817970]">
          Para deshabilitarla o eliminarla, primero finalizá sus pedidos
          activos.
        </p>
      )}
      {item.kind === 'table' && (
        <label className="block text-xs font-semibold">
          Forma
          <select
            className={field}
            value={item.shape}
            onChange={(event) =>
              change({ shape: event.target.value as Furniture['shape'] })
            }
          >
            <option value="square">Cuadrada</option>
            <option value="rectangle">Rectangular</option>
            <option value="circle">Circular</option>
          </select>
        </label>
      )}
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ['x', 'X', 0, 1200],
            ['y', 'Y', 0, 1200],
            ['width', 'Ancho', 24, 600],
            ['height', 'Alto', 24, 600],
            ['rotation', 'Rotación °', -360, 360],
          ] as const
        ).map(([key, label, min, max]) => (
          <label key={key} className="text-xs font-semibold">
            {label}
            <input
              type="number"
              min={min}
              max={max}
              className={field}
              value={item[key]}
              onChange={(event) =>
                change({ [key]: Number(event.target.value) })
              }
            />
          </label>
        ))}
      </div>
      <button
        type="button"
        disabled={item.activeOrders > 0}
        onClick={() => onRemove(item._id)}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 p-2 text-xs font-bold text-red-600 disabled:opacity-40"
      >
        <Trash2 size={14} /> Eliminar elemento
      </button>
    </div>
  );
}
