import assert from 'node:assert/strict';
import test from 'node:test';
import { furnitureInput, layoutInput } from './tables.schema';

const id = '507f1f77bcf86cd799439011';
const table = {
  kind: 'table',
  code: 'M1',
  name: 'Mesa 1',
  capacity: 4,
  shape: 'square',
  unavailable: false,
  x: 240,
  y: 360,
  width: 120,
  height: 90,
  rotation: 45,
};

test('mesa válida conserva geometría independiente del zoom', () => {
  const parsed = furnitureInput.parse({ ...table, zoneId: id });
  assert.equal(parsed.x, 240);
  assert.equal(parsed.rotation, 45);
});

test('el plano rechaza posiciones y dimensiones fuera de rango', () => {
  assert.equal(
    layoutInput.safeParse({ items: [{ ...table, id, x: -1 }] }).success,
    false,
  );
  assert.equal(
    layoutInput.safeParse({ items: [{ ...table, id, width: 10 }] }).success,
    false,
  );
  assert.equal(
    layoutInput.safeParse({ items: [{ ...table, id, x: 1150 }] }).success,
    false,
  );
});

test('no acepta una zona inválida ni un tipo desconocido', () => {
  assert.equal(
    furnitureInput.safeParse({ ...table, zoneId: 'bad' }).success,
    false,
  );
  assert.equal(
    furnitureInput.safeParse({ ...table, zoneId: id, kind: 'sofa' }).success,
    false,
  );
  assert.equal(
    furnitureInput.safeParse({ ...table, zoneId: id, kind: 'chair' }).success,
    false,
  );
  assert.equal(
    furnitureInput.safeParse({
      ...table,
      zoneId: id,
      kind: 'bar',
      shape: 'circle',
    }).success,
    false,
  );
});
