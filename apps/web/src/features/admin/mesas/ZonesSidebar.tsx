'use client';

import { useState } from 'react';
import { CirclePlus, Pencil, Trash2 } from 'lucide-react';
import type { TableZone } from '@/services/tables.service';

interface ZonesSidebarProps {
  zones: TableZone[];
  selectedId: string;
  editing: boolean;
  busy: boolean;
  onSelect: (id: string) => void;
  onSave: (name: string, id?: string) => Promise<boolean>;
  onDelete: (id: string) => void;
}

export function ZonesSidebar({
  zones,
  selectedId,
  editing,
  busy,
  onSelect,
  onSave,
  onDelete,
}: ZonesSidebarProps) {
  const [formId, setFormId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const openForm = (id: string) => {
    setFormId(id);
    setName(
      id === 'new' ? '' : zones.find((zone) => zone._id === id)?.name || '',
    );
  };
  const save = async () => {
    if (!name.trim() || busy || editing) return;
    if (
      await onSave(
        name.trim(),
        formId === 'new' ? undefined : formId || undefined,
      )
    )
      setFormId(null);
  };
  return (
    <aside className="h-fit rounded-2xl border border-[#eee4d8] bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-bold">Zonas</h2>
        <button
          type="button"
          aria-label="Crear zona"
          disabled={editing || busy}
          onClick={() => openForm('new')}
          className="rounded-lg p-2 text-[#D95A2B] hover:bg-orange-50 disabled:opacity-40"
        >
          <CirclePlus size={20} />
        </button>
      </div>
      <div className="space-y-1">
        {zones.map((zone) => (
          <button
            key={zone._id}
            type="button"
            disabled={editing || busy}
            onClick={() => {
              setFormId(null);
              onSelect(zone._id);
            }}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm font-semibold disabled:cursor-default ${selectedId === zone._id ? 'bg-[#D95A2B] text-white' : 'text-[#665e56] hover:bg-[#faf4ed]'}`}
          >
            <span>{zone.name}</span>
            <span>›</span>
          </button>
        ))}
      </div>
      {!zones.length && (
        <p className="text-sm text-[#817970]">
          Creá una zona para empezar a distribuir el mobiliario.
        </p>
      )}
      {formId && !editing && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          className="mt-4 space-y-2 border-t border-[#eee4d8] pt-4"
        >
          <label htmlFor="zone-name" className="text-xs font-semibold">
            Nombre de la zona
          </label>
          <input
            id="zone-name"
            className="w-full rounded-lg border border-[#e8ded2] bg-white px-3 py-2 text-sm focus:border-[#D95A2B] focus:outline-none"
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') setFormId(null);
            }}
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={busy || !name.trim()}
              className="rounded-lg bg-[#D95A2B] px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              Guardar
            </button>
            <button
              type="button"
              onClick={() => setFormId(null)}
              className="rounded-lg px-3 py-2 text-xs"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
      {selectedId && !editing && (
        <div className="mt-4 flex gap-2 border-t border-[#eee4d8] pt-4">
          <button
            type="button"
            disabled={busy}
            onClick={() => openForm(selectedId)}
            className="flex items-center gap-1 text-xs font-semibold text-[#776b60]"
          >
            <Pencil size={13} /> Renombrar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onDelete(selectedId)}
            className="ml-auto flex items-center gap-1 text-xs font-semibold text-red-600"
          >
            <Trash2 size={13} /> Eliminar
          </button>
        </div>
      )}
    </aside>
  );
}
