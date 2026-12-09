import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, requireRole, verifyPassword } from "./auth.js";

test("passwords are stored as verifiable one-way hashes", async () => {
  const password = "test-password-with-enough-length";
  const hash = await hashPassword(password);

  assert.notEqual(hash, password);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword("different-password", hash), false);
});

test("role middleware rejects unauthenticated and insufficiently privileged requests", () => {
  const response = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json() {},
  };
  const next = () => assert.fail("next should not be called");
  const adminOnly = requireRole("admin");

  adminOnly({ authUser: null }, response, next);
  assert.equal(response.statusCode, 401);

  adminOnly({ authUser: { role: "customer" } }, response, next);
  assert.equal(response.statusCode, 403);
});

test("role middleware allows an authorized user through", () => {
  let called = false;
  requireRole("admin")(
    { authUser: { role: "admin" } },
    { status() { return this; }, json() {} },
    () => { called = true; }
  );
  assert.equal(called, true);
});
