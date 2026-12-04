import type { Furniture } from '@/services/tables.service';
import { formatCurrency } from '@/utils/format';
import { KIND_LABEL, STATUS_CLASS, STATUS_LABEL } from './model';

interface TablesListProps {
  items: Furniture[];
  selectedId: string;
  onSelect: (id: string) => void;
}

export function TablesList({ items, selectedId, onSelect }: TablesListProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <button
          key={item._id}
          type="button"
          onClick={() => onSelect(item._id)}
          className={`rounded-xl border p-4 text-left transition hover:shadow-md ${selectedId === item._id ? 'border-[#D95A2B] ring-2 ring-orange-100' : 'border-[#eee4d8]'}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#a98e78]">
                {KIND_LABEL[item.kind]} · {item.code}
              </span>
              <h3 className="mt-1 font-bold">{item.name}</h3>
            </div>
            <span
              className={`rounded-full px-2 py-1 text-[10px] font-bold ${STATUS_CLASS[item.status]}`}
            >
              {STATUS_LABEL[item.status]}
            </span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-1 border-t pt-3 text-center">
            <div>
              <b className="block text-sm">{item.capacity}</b>
              <span className="text-[10px] text-[#817970]">Capacidad</span>
            </div>
            <div>
              <b className="block text-sm">{item.activeOrders}</b>
              <span className="text-[10px] text-[#817970]">Pedidos</span>
            </div>
            <div>
              <b className="block text-sm">
                {formatCurrency(item.activeTotal)}
              </b>
              <span className="text-[10px] text-[#817970]">En curso</span>
            </div>
          </div>
          {item.nextReservation && <p className="mt-3 text-xs font-semibold text-blue-700">Próxima reserva: {new Date(item.nextReservation.start).toLocaleString('es-AR', { timeZone: 'America/Argentina/Cordoba', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · {item.nextReservation.people} personas</p>}
          {item.presentReservation && <p className="mt-2 text-xs font-semibold text-orange-700">Hay clientes de una reserva presentes.</p>}
        </button>
      ))}
      {!items.length && (
        <p className="text-sm text-[#817970]">
          Todavía no hay mesas ni barras en esta zona.
        </p>
      )}
    </div>
  );
}
