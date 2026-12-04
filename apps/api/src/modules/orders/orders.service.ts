import { Order, IOrder } from './orders.model';
import { CouponsService } from '../coupons/coupons.service';
import { ConfigService } from '../config/config.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { ProductModel } from '../products/products.model';
import { CategoriaModel } from '../categories/categories.model';
import { AdicionalModel } from '../additionals/additionals.model';
import { GROUP_POPULATE } from '../products/products.service';
import { resolveProductConfiguration } from '../products/productConfig.resolver';
import { validateProductConfiguration } from '../products/productOptions.service';
import { DeliveryService } from '../delivery/delivery.service';
import { CreateOrderInput } from './orders.schema';
import { AppError } from '../../utils/appError';
import { ORDER_STATUSES, OrderStatus } from '../../constants';
import { Furniture, TableZone } from '../tables/tables.model';
import { Reservation } from '../reservations/reservations.model';

/** Limpia la dirección recibida: nunca se guarda HTML ni texto sin límite. */
function sanitizeAddress(value?: string | null): string | undefined {
  if (!value) return undefined;
  const clean = value
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
  return clean || undefined;
}

export const OrdersService = {
  createOrder: async (orderData: CreateOrderInput, pos?: { serviceType: 'dine_in' | 'pickup' | 'delivery'; tableId?: string; reservationId?: string }): Promise<IOrder> => {
    let table: { tableId: string; zoneName: string; furnitureName: string; furnitureCode: string } | undefined;
    if (pos?.serviceType === 'dine_in') {
      if (!pos.tableId) throw new AppError('Seleccioná una mesa o barra', 400);
      const item = await Furniture.findById(pos.tableId);
      if (!item || item.kind === 'chair' || item.unavailable) throw new AppError('La mesa o barra no está disponible', 400);
      const zone = await TableZone.findById(item.zoneId);
      if (!zone) throw new AppError('La zona no existe', 400);
      table = { tableId: item.id, zoneName: zone.name, furnitureName: item.name, furnitureCode: item.code };
      if (pos.reservationId) {
        const booking = await Reservation.findOne({ _id: pos.reservationId, tableId: item._id, status: 'present' });
        if (!booking) throw new AppError('La reserva no está presente en esta mesa', 409);
      }
    }
    const storeStatus = await ConfigService.getStatus();
    if (!ConfigService.isOpenNow(storeStatus)) {
      throw new AppError('El local está cerrado en este momento', 400);
    }

    let subtotal = 0;
    const validatedItems = [];
    const stockDecrements: { productId: string; quantity: number }[] = [];

    for (const item of orderData.items) {
      const product = await ProductModel.findById(item.productId).populate(GROUP_POPULATE);
      if (!product || !product.active) {
        throw new AppError('Uno de los productos no está disponible', 400);
      }

      const category = await CategoriaModel.findById(product.category);
      if (!category || !category.active) {
        throw new AppError('Uno de los productos no está disponible', 400);
      }

      if (product.controlStock) {
        if (product.stock <= 0) {
          throw new AppError(`El producto "${product.title}" se encuentra agotado`, 400);
        }
        if (item.quantity > product.stock) {
          throw new AppError(
            `Stock insuficiente para "${product.title}". Disponibles: ${product.stock}, solicitados: ${item.quantity}`,
            400
          );
        }
        stockDecrements.push({ productId: product._id.toString(), quantity: item.quantity });
      }

      let addonsPrice = 0;
      const additionals = [];

      for (const addon of item.additionals || []) {
        const adicional = await AdicionalModel.findById(addon.addonId);
        if (!adicional || !adicional.active) {
          throw new AppError('Uno de los adicionales no está disponible', 400);
        }
        addonsPrice += adicional.price * addon.quantity;
        additionals.push({
          addonId: adicional._id.toString(),
          name: adicional.title,
          price: adicional.price,
          quantity: addon.quantity,
        });
      }

      const configuracion = resolveProductConfiguration(product);
      const { ingredientes, precioIngredientes } = validateProductConfiguration(
        configuracion,
        item.ingredientes || []
      );

      const precioBaseUnidad = product.price;
      const precioIngredientesUnidad = precioIngredientes;
      const precioFinalUnidad = precioBaseUnidad + precioIngredientesUnidad;
      const totalLinea = precioFinalUnidad * item.quantity;

      subtotal += totalLinea + addonsPrice;

      validatedItems.push({
        productId: product._id.toString(),
        title: product.title,
        price: product.price,
        quantity: item.quantity,
        additionals,
        ingredientes,
        precioBaseUnidad,
        precioIngredientesUnidad,
        precioFinalUnidad,
        totalLinea,
      });
    }

    let discountPercent = 0;
    let discountAmount = 0;

    if (orderData.couponCode) {
      try {
        const coupon = await CouponsService.validateCoupon(
          orderData.couponCode,
          orderData.paymentMethod
        );
        discountPercent = coupon.discountPercent || 0;
        discountAmount = (subtotal * discountPercent) / 100;
      } catch (error: any) {
        throw new AppError(`Cupón inválido: ${error.message}`, 400);
      }
    }

    let deliveryCost = 0;
    let delivery: IOrder['delivery'] = undefined;

    if (orderData.deliveryType === 'delivery') {
      const address = sanitizeAddress(orderData.deliveryAddress);
      const coords = orderData.deliveryCoordinates || null;

      delivery = { address };

      // El costo de envío SIEMPRE lo calcula el backend con las coordenadas
      // reales: se ignora cualquier precio que venga del navegador.
      if (coords) {
        delivery.coordinates = { lat: coords.lat, lng: coords.lng };
        const quote = await DeliveryService.calculateSafe(coords.lat, coords.lng);
        if (quote) {
          delivery.distanceKm = quote.distanceKm;
          // 0 cuando está fuera de cobertura: el envío se coordina a mano.
          deliveryCost = quote.deliveryCost;
        }
      }
    }

    const total = subtotal - discountAmount + deliveryCost;

    if (stockDecrements.length > 0) {
      for (const dec of stockDecrements) {
        const product = await ProductModel.findById(dec.productId);
        if (!product || !product.controlStock) continue;

        const result = await ProductModel.updateOne(
          { _id: product._id, stock: { $gte: dec.quantity } },
          { $inc: { stock: -dec.quantity } }
        );

        if (result.modifiedCount === 0) {
          const fresh = await ProductModel.findById(dec.productId);
          const available = fresh?.stock ?? 0;
          throw new AppError(
            `Stock insuficiente para "${product.title}". Disponibles: ${available}, solicitados: ${dec.quantity}`,
            400
          );
        }
      }
    }

    const order = await Order.create({
      source: pos ? 'pos' : 'public',
      serviceType: pos?.serviceType,
      tableId: table?.tableId,
      reservationId: pos?.reservationId,
      tableSnapshot: table && { zoneName: table.zoneName, furnitureName: table.furnitureName, furnitureCode: table.furnitureCode },
      customer: {
        name: orderData.customer.name,
        phone: orderData.customer.phone,
      },
      items: validatedItems,
      deliveryType: orderData.deliveryType,
      paymentMethod: orderData.paymentMethod,
      couponCode: orderData.couponCode || null,
      discountPercent,
      subtotal,
      deliveryCost,
      total,
      status: 'pending',
      delivery,
    });

    await AnalyticsService.registerOrderCreated(order);

    return order;
  },

  viewAll: async (filters: Record<string, any> = {}): Promise<IOrder[]> => {
    return await Order.find(filters).sort({ createdAt: -1 }).lean();
  },

  viewById: async (id: string): Promise<IOrder | null> => {
    return await Order.findById(id);
  },

  // ================================================================
  // ⚠️ EN REVISIÓN (PENDIENTE — no cableado a ninguna ruta)
  // modify(): update genérico de una orden (Partial<IOrder>).
  // Si se usa, cablear a un PUT /admin/:id con schema que limite
  // qué campos se pueden tocar (no status/total/subtotal sueltos).
  // Revisar más adelante. Ver CHECKLIST_BLOQUE4_REVISION.txt.
  // ================================================================
  // modify: async (id: string, updateData: Partial<IOrder>): Promise<IOrder | null> => {
  //   return await Order.findByIdAndUpdate(id, updateData, { new: true });
  // },

  updateStatus: async (id: string, status: string): Promise<IOrder | null> => {
    if (!(ORDER_STATUSES as readonly string[]).includes(status)) {
      throw new AppError('Estado inválido', 400);
    }

    const oldOrder = await Order.findById(id);
    if (!oldOrder) return null;
    const oldStatus = oldOrder.status;

    const updated = await Order.findByIdAndUpdate(id, { status }, { new: true });

    if (updated) {
      if (oldStatus !== 'delivered' && status === 'delivered') {
        await AnalyticsService.registerDelivery(updated);
      } else if (oldStatus === 'delivered' && status !== 'delivered') {
        await AnalyticsService.revertDelivery(updated);
      }

      // Regla de negocio: un pedido "delivered" está 100% del lado del cliente,
      // por lo que el pago se da por acreditado (salvo que esté reembolsado).
      if (
        status === 'delivered' &&
        updated.paymentStatus !== 'approved' &&
        updated.paymentStatus !== 'refunded'
      ) {
        updated.paymentStatus = 'approved';
        await updated.save();
      }

      if (oldStatus !== 'cancelled' && status === 'cancelled') {
        for (const item of oldOrder.items) {
          const product = await ProductModel.findById(item.productId);
          if (product && product.controlStock) {
            product.stock += item.quantity;
            await product.save();
          }
        }
      }
    }

    return updated;
  },

  deleteById: async (id: string): Promise<boolean> => {
    const order = await Order.findById(id);
    if (order && order.status !== 'cancelled') {
      for (const item of order.items) {
        const product = await ProductModel.findById(item.productId);
        if (product && product.controlStock) {
          product.stock += item.quantity;
          await product.save();
        }
      }
    }
    const result = await Order.findByIdAndDelete(id);
    return !!result;
  },

  countByStatus: async (status: OrderStatus): Promise<number> => {
    return await Order.countDocuments({ status });
  },

  updateDeliveryCost: async (id: string, deliveryCost: number): Promise<IOrder | null> => {
    const order = await Order.findById(id);
    if (!order) return null;
    if (typeof deliveryCost !== 'number' || deliveryCost < 0) {
      throw new AppError('El costo de envío debe ser un número positivo', 400);
    }

    const newTotal = order.subtotal - (order.subtotal * order.discountPercent) / 100 + deliveryCost;

    return await Order.findByIdAndUpdate(
      id,
      { deliveryCost, total: newTotal },
      { new: true }
    );
  },
};
