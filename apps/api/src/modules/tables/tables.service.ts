import mongoose from 'mongoose';
import { Order } from '../orders/orders.model';
import { OrderStatus } from '../../constants';
import { AppError } from '../../utils/appError';
import { Furniture, TableZone } from './tables.model';
import { furnitureInput, LayoutItem } from './tables.schema';
import { Reservation } from '../reservations/reservations.model';

const activeStatuses: OrderStatus[] = [
  'pending',
  'confirmed',
  'preparing',
  'ready',
];
const futureReservation = (ids: (string | mongoose.Types.ObjectId)[]) => Reservation.findOne({
  tableId: { $in: ids }, $or: [{ status: 'present' }, { status: { $in: ['pending', 'confirmed'] }, end: { $gt: new Date() } }],
}).select('code start');
function reservationConflict(booking: { code: string; start: Date }): AppError {
  const when = booking.start.toLocaleString('es-AR', { timeZone: 'America/Argentina/Cordoba' });
  return new AppError(`Resolvé la reserva ${booking.code} (${when}) antes de modificar esta mesa o zona`, 409);
}

function validId(id: string): string {
  if (!mongoose.isValidObjectId(id)) throw new AppError('Id inválido', 400);
  return id;
}

function rethrowDuplicateCode(error: unknown): never {
  if ((error as { code?: number }).code === 11000) {
    throw new AppError('Ya existe ese identificador en la zona', 409);
  }
  throw error;
}

export const TablesService = {
  zones: () => TableZone.find().sort({ order: 1, name: 1 }).lean(),

  createZone: (body: { name: string; order?: number }) =>
    TableZone.create(body),

  async updateZone(id: string, body: { name?: string; order?: number }) {
    const zone = await TableZone.findByIdAndUpdate(validId(id), body, {
      new: true,
      runValidators: true,
    });
    if (!zone) throw new AppError('Zona no encontrada', 404);
    return zone;
  },

  async removeZone(id: string) {
    validId(id);
    await mongoose.connection.transaction(async (session) => {
      const zone = await TableZone.findById(id).session(session).select('_id');
      if (!zone) throw new AppError('Zona no encontrada', 404);
      const furniture = await Furniture.find({ zoneId: id })
        .session(session)
        .select('_id')
        .lean();
      if (
        furniture.length &&
        (await Order.exists({
          tableId: { $in: furniture.map((item) => item._id) },
          status: { $in: activeStatuses },
        }).session(session))
      ) {
        throw new AppError('La zona tiene mesas con pedidos activos', 409);
      }
      const booking = await futureReservation(furniture.map((item) => item._id)).session(session);
      if (booking) throw reservationConflict(booking);
      await Furniture.deleteMany({ zoneId: id }).session(session);
      await TableZone.deleteOne({ _id: id }).session(session);
    });
    return { id };
  },

  async furniture(zoneId: string) {
    validId(zoneId);
    const items = await Furniture.find({
      zoneId,
      kind: { $in: ['table', 'bar'] },
    })
      .sort({ createdAt: 1 })
      .lean();
    if (!items.length) return [];

    // MongoDB agrupa los pedidos; evitamos traer todas las órdenes activas a Node.
    const totals = await Order.aggregate<{
      _id: mongoose.Types.ObjectId;
      count: number;
      total: number;
    }>([
      {
        $match: {
          tableId: { $in: items.map((item) => item._id) },
          status: { $in: activeStatuses },
        },
      },
      {
        $group: {
          _id: '$tableId',
          count: { $sum: 1 },
          total: { $sum: '$total' },
        },
      },
    ]);
    const byTable = new Map(totals.map((entry) => [String(entry._id), entry]));
    const reservations = await Reservation.find({
      tableId: { $in: items.map((item) => item._id) },
      $or: [{ status: 'present' }, { status: { $in: ['pending', 'confirmed'] }, end: { $gt: new Date() } }],
    }).select('tableId status start end people').sort({ start: 1 }).lean();
    const byReservation = new Map<string, typeof reservations>();
    for (const reservation of reservations) {
      const id = String(reservation.tableId);
      byReservation.set(id, [...(byReservation.get(id) || []), reservation]);
    }
    return items.map((item) => {
      const metrics = byTable.get(String(item._id));
      const bookings = byReservation.get(String(item._id)) || [];
      const now = Date.now();
      const present = bookings.some((reservation) => reservation.status === 'present');
      const reservedNow = bookings.some((reservation) => reservation.status !== 'present' && reservation.start.getTime() <= now && reservation.end.getTime() > now);
      const next = bookings.find((reservation) => reservation.status !== 'present' && reservation.start.getTime() > now);
      return {
        ...item,
        status: item.unavailable
          ? 'unavailable'
          : metrics?.count || present
            ? 'occupied'
            : reservedNow ? 'reserved' : 'free',
        activeOrders: metrics?.count ?? 0,
        activeTotal: metrics?.total ?? 0,
        nextReservation: next ? { start: next.start, people: next.people, status: next.status } : null,
        presentReservation: present,
      };
    });
  },

  async createFurniture(body: Record<string, unknown>) {
    if (!(await TableZone.exists({ _id: body.zoneId as string })))
      throw new AppError('Zona no encontrada', 404);
    try {
      return await Furniture.create(body);
    } catch (error) {
      return rethrowDuplicateCode(error);
    }
  },

  async updateFurniture(id: string, body: Record<string, unknown>) {
    validId(id);
    try {
      return await mongoose.connection.transaction(async (session) => {
        const existing = await Furniture.findById(id).session(session);
        if (!existing || existing.kind === 'chair')
          throw new AppError('Mesa o barra no encontrada', 404);
        const zoneId = String(body.zoneId ?? existing.zoneId);
        if (!(await TableZone.exists({ _id: zoneId }).session(session)))
          throw new AppError('Zona no encontrada', 404);
        const parsed = furnitureInput.safeParse({
          ...existing.toObject(),
          ...body,
          zoneId,
        });
        if (!parsed.success)
          throw new AppError(parsed.error.issues[0]?.message ?? 'Datos inválidos', 400);
        if (
          (parsed.data.unavailable || zoneId !== String(existing.zoneId)) &&
          (await Order.exists({ tableId: id, status: { $in: activeStatuses } }).session(session))
        )
          throw new AppError('La mesa tiene pedidos activos', 409);
        if (
          parsed.data.unavailable ||
          zoneId !== String(existing.zoneId) ||
          parsed.data.capacity < existing.capacity ||
          parsed.data.kind !== existing.kind ||
          parsed.data.name !== existing.name ||
          parsed.data.code !== existing.code
        ) {
          const booking = await futureReservation([id]).session(session);
          if (booking) throw reservationConflict(booking);
        }
        return Furniture.findByIdAndUpdate(id, parsed.data, {
          new: true,
          runValidators: true,
          session,
        });
      });
    } catch (error) {
      return rethrowDuplicateCode(error);
    }
  },

  async removeFurniture(id: string) {
    validId(id);
    await mongoose.connection.transaction(async (session) => {
      if (await Order.exists({ tableId: id, status: { $in: activeStatuses } }).session(session))
        throw new AppError('La mesa tiene pedidos activos', 409);
      const booking = await futureReservation([id]).session(session);
      if (booking) throw reservationConflict(booking);
      const item = await Furniture.findByIdAndDelete(id).session(session);
      if (!item) throw new AppError('Elemento no encontrado', 404);
    });
    return { id };
  },

  // Guarda altas, cambios y bajas de una zona como una sola operación. Las sillas
  // antiguas no participan: ahora son marcas visuales derivadas de la capacidad.
  async saveLayout(zoneId: string, items: LayoutItem[]) {
    validId(zoneId);
    const ids = items.flatMap((item) => (item.id ? [item.id] : []));
    if (new Set(ids).size !== ids.length)
      throw new AppError('Elementos duplicados', 400);
    const codes = items.map((item) => item.code.toLocaleLowerCase('es-AR'));
    if (new Set(codes).size !== codes.length)
      throw new AppError(
        'Los identificadores deben ser únicos en la zona',
        400,
      );

    try {
      await mongoose.connection.transaction(async (session) => {
        if (!(await TableZone.exists({ _id: zoneId }).session(session)))
          throw new AppError('Zona no encontrada', 404);
        const existing = await Furniture.find({
          zoneId,
          kind: { $in: ['table', 'bar'] },
        })
          .session(session)
          .lean();
        const byId = new Map(existing.map((item) => [String(item._id), item]));
        if (ids.some((id) => !byId.has(id)))
          throw new AppError('Hay elementos fuera de la zona', 400);

        const incomingIds = new Set(ids);
        const removed = existing.filter(
          (item) => !incomingIds.has(String(item._id)),
        );
        const disabled = items
          .filter((item) => item.id && item.unavailable)
          .map((item) => item.id!);
        const blockedIds = [...removed.map((item) => item._id), ...disabled];
        if (
          blockedIds.length &&
          (await Order.exists({
            tableId: { $in: blockedIds },
            status: { $in: activeStatuses },
          }).session(session))
        ) {
          throw new AppError(
            'No se puede eliminar o deshabilitar una mesa con pedidos activos',
            409,
          );
        }
        const incompatible = items.filter((item) => item.id && byId.has(item.id) &&
          (item.capacity < byId.get(item.id)!.capacity || item.kind !== byId.get(item.id)!.kind ||
            item.name !== byId.get(item.id)!.name || item.code !== byId.get(item.id)!.code))
          .map((item) => item.id!);
        const booking = await futureReservation([...blockedIds, ...incompatible]).session(session);
        if (booking) throw reservationConflict(booking);

        if (removed.length)
          await Furniture.deleteMany({
            _id: { $in: removed.map((item) => item._id) },
            zoneId,
          }).session(session);

        // Evita conflictos del índice único al intercambiar códigos entre mesas.
        for (const item of items) {
          if (item.id && byId.get(item.id)?.code !== item.code) {
            await Furniture.updateOne(
              { _id: item.id, zoneId },
              { $set: { code: `~${item.id}` } },
              { session },
            );
          }
        }

        if (items.length)
          await Furniture.bulkWrite(
            items.map(({ id, ...fields }) =>
              id
                ? {
                    updateOne: {
                      filter: {
                        _id: new mongoose.Types.ObjectId(id),
                        zoneId: new mongoose.Types.ObjectId(zoneId),
                      },
                      update: { $set: fields },
                    },
                  }
                : {
                    insertOne: {
                      document: {
                        zoneId: new mongoose.Types.ObjectId(zoneId),
                        ...fields,
                      },
                    },
                  },
            ),
            { session },
          );
      });
    } catch (error) {
      rethrowDuplicateCode(error);
    }
    return this.furniture(zoneId);
  },

  async orders(id: string) {
    validId(id);
    const item = await Furniture.findById(id).select('kind').lean();
    if (!item || item.kind === 'chair')
      throw new AppError('Mesa o barra no encontrada', 404);
    return Order.find({ tableId: id }).sort({ createdAt: -1 }).lean();
  },
};
