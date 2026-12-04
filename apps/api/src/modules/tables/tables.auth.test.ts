import assert from 'node:assert/strict';
import test from 'node:test';
import jwt from 'jsonwebtoken';
import app from '../../app';

test('mesas y alta POS requieren rol administrativo', async () => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret';
  const server = app.listen(0);
  try {
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('No se pudo iniciar el servidor de prueba');
    const base = `http://127.0.0.1:${address.port}`;
    const guestToken = jwt.sign({ role: 'user' }, process.env.JWT_SECRET);
    const ownerToken = jwt.sign({ role: 'owner' }, process.env.JWT_SECRET);
    assert.equal((await fetch(`${base}/api/tables/zones`)).status, 401);
    assert.equal(
      (
        await fetch(`${base}/api/tables/zones`, {
          headers: { authorization: `Bearer ${guestToken}` },
        })
      ).status,
      403,
    );
    assert.equal(
      (
        await fetch(`${base}/api/orders/admin/pos`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${guestToken}`,
            'content-type': 'application/json',
          },
          body: '{}',
        })
      ).status,
      403,
    );
    // El owner supera la autorización y recibe la validación del body, sin tocar MongoDB.
    assert.equal(
      (
        await fetch(`${base}/api/orders/admin/pos`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${ownerToken}`,
            'content-type': 'application/json',
          },
          body: '{}',
        })
      ).status,
      400,
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  }
});
