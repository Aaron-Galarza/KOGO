'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  tablesService,
  type Furniture,
  type TableZone,
} from '@/services/tables.service';
import { getApiError } from '@/utils/apiError';

interface POSTableSelectorProps {
  selectedId: string;
  disabled: boolean;
  onSelect: (table: Furniture | null) => void;
  onError: (message: string) => void;
}

/** Permite elegir también mesas ocupadas: una mesa puede tener varios pedidos. */
export function POSTableSelector({
  selectedId,
  disabled,
  onSelect,
  onError,
}: POSTableSelectorProps) {
  const [zones, setZones] = useState<TableZone[]>([]);
  const [zoneId, setZoneId] = useState('');
  const [tables, setTables] = useState<Furniture[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    tablesService
      .zones()
      .then((result) => {
        if (!live) return;
        setZones(result);
        setZoneId(result[0]?._id || '');
        setLoading(false);
      })
      .catch((err) => {
        if (live) {
          onError(getApiError(err, 'No se pudieron cargar las zonas'));
          setLoading(false);
        }
      });
    return () => {
      live = false;
    };
  }, [onError]);

  useEffect(() => {
    if (!zoneId) return;
    let live = true;
    tablesService
      .furniture(zoneId)
      .then((result) => {
        if (live) setTables(result);
      })
      .catch((err) => {
        if (live) onError(getApiError(err, 'No se pudieron cargar las mesas'));
      });
    return () => {
      live = false;
    };
  }, [zoneId, onError]);

  return (
    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
      <select
        aria-label="Zona"
        disabled={disabled || loading}
        value={zoneId}
        onChange={(event) => {
          setZoneId(event.target.value);
          setTables([]);
          onSelect(null);
        }}
        className="rounded-lg border border-orange-200 bg-white p-2 text-sm"
      >
        <option value="">Seleccioná zona</option>
        {zones.map((zone) => (
          <option key={zone._id} value={zone._id}>
            {zone.name}
          </option>
        ))}
      </select>
      <select
        aria-label="Mesa o barra"
        disabled={disabled || loading || !zoneId}
        value={selectedId}
        onChange={(event) =>
          onSelect(
            tables.find((table) => table._id === event.target.value) || null,
          )
        }
        className="rounded-lg border border-orange-200 bg-white p-2 text-sm"
      >
        <option value="">Seleccioná mesa o barra</option>
        {tables
          .filter((table) => !table.unavailable)
          .map((table) => (
            <option key={table._id} value={table._id}>
              {table.name}
              {table.activeOrders ? ` · ${table.activeOrders} pedido(s)` : ''}
            </option>
          ))}
      </select>
      {!loading && !zones.length && (
        <p className="text-xs text-[#87502f] sm:col-span-2">
          Primero configurá una zona y su mobiliario en{' '}
          <Link href="/admin/mesas" className="font-bold underline">
            Mesas
          </Link>
          .
        </p>
      )}
      {!loading && zoneId && !tables.some((table) => !table.unavailable) && (
        <p className="text-xs text-[#87502f] sm:col-span-2">
          No hay mesas ni barras disponibles en esta zona.
        </p>
      )}
    </div>
  );
}
