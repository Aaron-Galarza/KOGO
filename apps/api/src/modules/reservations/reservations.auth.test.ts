import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";
import app from "../../app";

test("las operaciones administrativas de reservas y reseñas requieren rol", async () => {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-secret";
  const server = app.listen(0);
  try {
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Servidor de prueba no disponible");
    const base = `http://127.0.0.1:${address.port}/api`;
    const guest = jwt.sign({ role: "user" }, process.env.JWT_SECRET);
    const owner = jwt.sign({ role: "owner" }, process.env.JWT_SECRET);
    for (const route of [
      "/reservations/admin",
      "/reservations/admin/config",
      "/reviews/admin",
    ]) {
      assert.equal((await fetch(`${base}${route}`)).status, 401);
      assert.equal(
        (
          await fetch(`${base}${route}`, {
            headers: { authorization: `Bearer ${guest}` },
          })
        ).status,
        403,
      );
    }
    assert.equal(
      (
        await fetch(`${base}/reservations/admin`, {
          method: "POST",
          headers: {
            authorization: `Bearer ${owner}`,
            "content-type": "application/json",
          },
          body: "{}",
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await fetch(`${base}/reviews/admin/507f1f77bcf86cd799439011/status`, {
          method: "PATCH",
          headers: {
            authorization: `Bearer ${owner}`,
            "content-type": "application/json",
          },
          body: "{}",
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
