import assert from 'node:assert/strict';
import test from 'node:test';
import { CreateOrderSchema, CreatePosOrderSchema } from './orders.schema';

const base = {
  customer: { name: 'Cliente POS', phone: '00' },
  items: [{ productId: '507f1f77bcf86cd799439011', quantity: 1 }],
  deliveryType: 'pickup' as const,
  paymentMethod: 'cash' as const,
};

test('el POS exige mesa para consumo en el local', () => {
  assert.equal(
    CreatePosOrderSchema.safeParse({ ...base, serviceType: 'dine_in' }).success,
    false,
  );
  assert.equal(
    CreatePosOrderSchema.safeParse({
      ...base,
      serviceType: 'dine_in',
      tableId: '507f1f77bcf86cd799439012',
    }).success,
    true,
  );
});

test('retiro y delivery no necesitan ni aceptan mesa', () => {
  assert.equal(
    CreatePosOrderSchema.safeParse({ ...base, serviceType: 'pickup' }).success,
    true,
  );
  assert.equal(
    CreatePosOrderSchema.safeParse({
      ...base,
      serviceType: 'pickup',
      tableId: '507f1f77bcf86cd799439012',
    }).success,
    false,
  );
  assert.equal(
    CreatePosOrderSchema.safeParse({
      ...base,
      serviceType: 'delivery',
      deliveryType: 'delivery',
      deliveryAddress: 'Calle 123',
    }).success,
    true,
  );
});

test('el checkout público conserva su contrato sin mesa', () => {
  assert.equal(CreateOrderSchema.safeParse(base).success, true);
});
