import { z } from 'zod';
import { ORDER_STATUSES, PAYMENT_METHODS, DELIVERY_TYPES } from '../../constants';

const AdditionalItemSchema = z.object({
  addonId: z.string().min(1, 'El id del adicional es requerido'),
  quantity: z.number().positive('La cantidad debe ser mayor a 0'),
});

const IngredienteElegidoSchema = z.object({
  grupoId: z.string().min(1, 'El id del grupo es requerido'),
  ingredienteId: z.string().min(1, 'El id del ingrediente es requerido'),
  cantidad: z.number().int().positive('La cantidad debe ser mayor a 0').optional(),
});

const OrderItemSchema = z.object({
  productId: z.string().min(1, 'El id del producto es requerido'),
  quantity: z.number().positive('La cantidad debe ser mayor a 0'),
  additionals: z.array(AdditionalItemSchema).optional().default([]),
  ingredientes: z.array(IngredienteElegidoSchema).optional().default([]),
});

export const CreateOrderSchema = z.object({
  customer: z.object({
    name: z.string().min(2, 'El nombre debe tener mínimo 2 caracteres').max(100),
    phone: z
      .string()
      .max(20, 'El teléfono es demasiado largo')
      .refine(
        (value) => value === '00' || value.replace(/\D/g, '').length >= 10,
        'El teléfono debe tener mínimo 10 dígitos'
      ),
  }),
  items: z.array(OrderItemSchema).min(1, 'Debe haber al menos un artículo'),
  deliveryType: z.enum(DELIVERY_TYPES, {
    error: 'Tipo de entrega inválido',
  }),
  paymentMethod: z.enum(PAYMENT_METHODS, {
    error: 'Método de pago inválido',
  }),
  couponCode: z.string().optional().nullable(),
  deliveryAddress: z
    .string()
    .max(200, 'La dirección es demasiado larga')
    .optional()
    .nullable(),
  // Coordenadas (las valida el backend; el navegador NUNCA manda el precio).
  deliveryCoordinates: z
    .object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    })
    .nullable()
    .optional(),
}).refine(
  (data) => {
    if (data.deliveryType === 'delivery') {
      return !!data.deliveryAddress && data.deliveryAddress.trim().length > 0;
    }
    return true;
  },
  {
    message: 'La dirección es requerida cuando el tipo de envío es delivery',
    path: ['deliveryAddress'],
  }
);

export const CreatePosOrderSchema = CreateOrderSchema.safeExtend({
  serviceType: z.enum(['dine_in', 'pickup', 'delivery']),
  tableId: z.string().regex(/^[a-f\d]{24}$/i, 'Mesa inválida').optional(),
  reservationId: z.string().regex(/^[a-f\d]{24}$/i, 'Reserva inválida').optional(),
}).superRefine((data, ctx) => {
  if (data.serviceType === 'dine_in' && !data.tableId) ctx.addIssue({ code: 'custom', path: ['tableId'], message: 'Seleccioná una mesa o barra' });
  if ((data.serviceType === 'delivery') !== (data.deliveryType === 'delivery')) ctx.addIssue({ code: 'custom', path: ['deliveryType'], message: 'Tipo de entrega incompatible' });
  if (data.serviceType !== 'dine_in' && data.tableId) ctx.addIssue({ code: 'custom', path: ['tableId'], message: 'La mesa solo corresponde a consumo en el local' });
  if (data.serviceType !== 'dine_in' && data.reservationId) ctx.addIssue({ code: 'custom', path: ['reservationId'], message: 'La reserva solo corresponde a consumo en el local' });
});

export const UpdateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES, { error: 'Estado inválido' }),
});

export const UpdateDeliveryCostSchema = z.object({
  deliveryCost: z.number().min(0, 'El costo de envío no puede ser negativo'),
});

export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;
export type CreatePosOrderInput = z.infer<typeof CreatePosOrderSchema>;
export type UpdateOrderStatus = z.infer<typeof UpdateOrderStatusSchema>;
export type UpdateDeliveryCost = z.infer<typeof UpdateDeliveryCostSchema>;
