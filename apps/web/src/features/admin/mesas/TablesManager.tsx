'use client';

import { useEffect, useState } from 'react';
import { reservationsService, type Availability } from '@/services/reservations.service';

import {
  Armchair,
  LayoutGrid,
  List,
  Map,
  Pencil,
  Plus,
  Save,
} from 'lucide-react';
import { formatCurrency } from '@/utils/format';
import { FurnitureEditor } from './FurnitureEditor';
import { KIND_LABEL, STATUS_CLASS, STATUS_LABEL } from './model';
import { TableMap } from './TableMap';
import { TableOrders } from './TableOrders';
import { TablesList } from './TablesList';
import { useTablesManager } from './useTablesManager';
import { ZonesSidebar } from './ZonesSidebar';

export function TablesManager() {
  const state = useTablesManager();
  const [queryDate,setQueryDate] = useState('');
  const [minDate] = useState(()=>new Date(Date.now()-10_800_000).toISOString().slice(0,10));
  const [queryTime,setQueryTime] = useState('');
  const [availability,setAvailability] = useState<Availability|null>(null);
  useEffect(()=>{
    if (!queryDate || !queryTime) return;
    let live=true;
    reservationsService.adminAvailability(queryDate,1,queryTime)
      .then(result=>{if(live)setAvailability(result);})
      .catch(()=>{if(live)setAvailability(null);});
    return ()=>{live=false;};
  },[queryDate,queryTime,state.items]);
  const currentZone = state.zones.find((zone) => zone._id === state.zoneId);
  const futureZone = availability?.zones.find((zone)=>zone._id===state.zoneId);
  const futureReserved = new Set(futureZone?.tables.filter((table)=>!table.available).map((table)=>table._id));
  const visible = state.editing ? state.draft : state.items.map(item=>({
    ...item, status: queryDate && queryTime && !item.unavailable && !item.presentReservation && futureReserved.has(item._id) ? 'reserved' as const : item.status,
  }));
  return (
    <div className="cart-bg min-h-screen p-3 text-[#29231e] md:p-6">
      <div className="mx-auto max-w-[1500px]">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#D95A2B]">
              Organización del salón
            </p>
            <h1 className="mt-1 flex items-center gap-2 text-2xl font-extrabold font-[var(--font-montserrat)]">
              <Armchair /> Mesas
            </h1>
            <p className="mt-1 text-sm text-[#746d65]">
              Gestioná zonas, ubicaciones y pedidos desde un mismo lugar.
            </p>
          </div>
          <div className="flex gap-2">
            {(['free', 'occupied', 'reserved', 'unavailable'] as const).map((status) => (
              <span
                key={status}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_CLASS[status]}`}
              >
                ● {STATUS_LABEL[status]}
              </span>
            ))}
          </div>
        </header>
        {(state.error || state.msg) && (
          <div
            role="status"
            className={`mb-4 rounded-xl px-4 py-3 text-sm ${state.error ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}
          >
            {state.error || state.msg}
          </div>
        )}
        <div className="grid gap-4 lg:grid-cols-[255px_minmax(0,1fr)]">
          <ZonesSidebar
            zones={state.zones}
            selectedId={state.zoneId}
            editing={state.editing}
            busy={state.busy}
            onSelect={state.selectZone}
            onSave={state.saveZone}
            onDelete={state.removeZone}
          />
          <main className="min-w-0 rounded-2xl border border-[#eee4d8] bg-white p-4 shadow-sm md:p-5">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold">
                  {currentZone?.name || 'Seleccioná una zona'}
                </h2>
                <p className="text-xs text-[#817970]">
                  {state.items.length} mesas y barras ·{' '}
                  {
                    state.items.filter((item) => item.status === 'occupied')
                      .length
                  }{' '}
                  ocupadas
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-xl bg-[#f6f1eb] p-1">
                  <button
                    type="button"
                    onClick={() => state.setView('list')}
                    disabled={state.editing}
                    className={`flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold ${state.view === 'list' ? 'bg-white text-[#D95A2B] shadow-sm' : 'text-[#777]'}`}
                  >
                    <List size={15} /> Lista
                  </button>
                  <button
                    type="button"
                    onClick={() => state.setView('map')}
                    className={`flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold ${state.view === 'map' ? 'bg-white text-[#D95A2B] shadow-sm' : 'text-[#777]'}`}
                  >
                    <Map size={15} /> Mapa
                  </button>
                </div>
                {state.zoneId &&
                  (state.editing ? (
                    <>
                      <button
                        type="button"
                        disabled={state.busy}
                        onClick={state.cancelEdit}
                        className="rounded-lg border px-3 py-2 text-xs font-bold"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={state.busy}
                        onClick={state.saveLayout}
                        className="flex items-center gap-1 rounded-lg bg-[#D95A2B] px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                      >
                        <Save size={15} /> Guardar plano
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={state.startEdit}
                      className="flex items-center gap-1 rounded-lg bg-[#D95A2B] px-3 py-2 text-xs font-bold text-white"
                    >
                      <Pencil size={15} /> Editar plano
                    </button>
                  ))}
              </div>
            </div>
            {!state.zoneId ? (
              <div className="grid min-h-[400px] place-content-center text-center text-[#817970]">
                <LayoutGrid className="mx-auto mb-3" size={40} />
                <p>Creá o seleccioná una zona para comenzar.</p>
              </div>
            ) : (
              <>
                {!state.editing && <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl bg-blue-50 p-3"><label className="text-xs font-bold">Consultar fecha<input type="date" min={minDate} value={queryDate} onChange={event=>{setQueryDate(event.target.value);setAvailability(null);}} className="mt-1 block rounded-lg border p-2"/></label><label className="text-xs font-bold">Horario<input type="time" value={queryTime} onChange={event=>{setQueryTime(event.target.value);setAvailability(null);}} className="mt-1 block rounded-lg border p-2"/></label><button onClick={()=>{setQueryDate('');setQueryTime('');setAvailability(null);}} className="rounded-lg border bg-white px-3 py-2 text-xs font-bold">Ver estado actual</button><p className="text-xs text-blue-800">Azul: mesa reservada para el horario consultado.</p></div>}
                {state.editing && (
                  <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-orange-50 p-3">
                    <span className="mr-2 text-xs font-bold text-[#87502f]">
                      Agregar al plano
                    </span>
                    {(['table', 'bar'] as const).map((kind) => (
                      <button
                        type="button"
                        key={kind}
                        onClick={() => state.add(kind)}
                        className="flex items-center gap-1 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-[#8c4a2d] shadow-sm"
                      >
                        <Plus size={14} /> {KIND_LABEL[kind]}
                      </button>
                    ))}
                    <span className="ml-auto text-xs text-[#956d57]">
                      Arrastrá para mover; ajustá medidas en el panel.
                    </span>
                  </div>
                )}
                {state.view === 'list' ? (
                  <TablesList
                    items={visible}
                    selectedId={state.selectedId}
                    onSelect={state.selectItem}
                  />
                ) : (
                  <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_250px]">
                    <TableMap
                      zoneName={currentZone?.name || ''}
                      items={visible}
                      editing={state.editing}
                      selectedId={state.selectedId}
                      onSelect={state.selectItem}
                      onMove={(id, x, y) => state.updateDraft(id, { x, y })}
                    />
                    <div className="rounded-xl border border-[#eee4d8] p-4">
                      {state.editing ? (
                        <FurnitureEditor
                          item={state.selected}
                          onChange={state.updateDraft}
                          onRemove={state.remove}
                          onClose={() => state.selectItem('')}
                        />
                      ) : (
                        <>
                          <h3 className="font-bold">
                            {state.selected?.name || 'Seleccioná una mesa'}
                          </h3>
                          <p className="mt-2 text-sm text-[#817970]">
                            {state.selected
                              ? `${state.selected.activeOrders} pedidos activos · ${formatCurrency(state.selected.activeTotal)}`
                              : 'Consultá pedidos y estados tocando una mesa o barra.'}
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                )}
                {!state.editing && state.selected && (
                  <TableOrders
                    table={state.selected}
                    orders={state.orders}
                    updatingId={state.updatingOrderId}
                    onClose={() => state.selectItem('')}
                    onStatusChange={state.updateStatus}
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
