import type {
  Furniture,
  FurnitureKind,
  LayoutItem,
} from '@/services/tables.service';

export const PLAN_SIZE = 1200;
export const KIND_LABEL: Record<FurnitureKind, string> = {
  table: 'Mesa',
  bar: 'Barra',
};
export const STATUS_LABEL: Record<Furniture['status'], string> = {
  free: 'Libre',
  occupied: 'Ocupada',
  unavailable: 'No disponible',
  reserved: 'Reservada',
};
export const STATUS_CLASS: Record<Furniture['status'], string> = {
  free: 'bg-emerald-100 text-emerald-800',
  occupied: 'bg-orange-100 text-orange-800',
  unavailable: 'bg-gray-200 text-gray-600',
  reserved: 'bg-blue-100 text-blue-800',
};

export function newFurniture(
  kind: FurnitureKind,
  zoneId: string,
  index: number,
): Furniture {
  return {
    _id: `new-${crypto.randomUUID()}`,
    zoneId,
    kind,
    code: `${kind === 'table' ? 'M' : 'B'}-${crypto.randomUUID().slice(0, 6)}`,
    name: `${KIND_LABEL[kind]} ${index}`,
    capacity: kind === 'bar' ? 4 : 2,
    shape: kind === 'bar' ? 'rectangle' : 'square',
    unavailable: false,
    x: 100 + index * 18,
    y: 100 + index * 18,
    width: kind === 'bar' ? 180 : 110,
    height: 90,
    rotation: 0,
    status: 'free',
    activeOrders: 0,
    activeTotal: 0,
  };
}

/** Los asientos son marcas visuales; no tienen modelo ni posición persistida. */
export function seatPositions(
  item: Pick<Furniture, 'kind' | 'capacity' | 'shape' | 'width' | 'height'>,
): { left: number; top: number }[] {
  const count = Math.min(Math.max(item.capacity, 0), 16);
  if (!count) return [];
  if (item.kind === 'bar')
    return Array.from({ length: count }, (_, index) => ({
      left: ((index + 1) * item.width) / (count + 1),
      top: -13,
    }));
  if (item.shape === 'circle')
    return Array.from({ length: count }, (_, index) => {
      const angle = (2 * Math.PI * index) / count - Math.PI / 2;
      return {
        left: item.width / 2 + Math.cos(angle) * (item.width / 2 + 12),
        top: item.height / 2 + Math.sin(angle) * (item.height / 2 + 12),
      };
    });
  const perimeter = 2 * (item.width + item.height);
  return Array.from({ length: count }, (_, index) => {
    const distance = ((index + 0.5) * perimeter) / count;
    if (distance < item.width) return { left: distance, top: -13 };
    if (distance < item.width + item.height)
      return { left: item.width + 13, top: distance - item.width };
    if (distance < 2 * item.width + item.height)
      return {
        left: item.width - (distance - item.width - item.height),
        top: item.height + 13,
      };
    return {
      left: -13,
      top: item.height - (distance - 2 * item.width - item.height),
    };
  });
}

export function toLayoutItem(item: Furniture): LayoutItem {
  return {
    ...(item._id.startsWith('new-') ? {} : { id: item._id }),
    kind: item.kind,
    code: item.code,
    name: item.name,
    capacity: item.capacity,
    shape: item.shape,
    unavailable: item.unavailable,
    x: item.x,
    y: item.y,
    width: item.width,
    height: item.height,
    rotation: item.rotation,
  };
}
