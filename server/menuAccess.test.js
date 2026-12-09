import test from "node:test";
import assert from "node:assert/strict";
import { canManageMenuStall } from "./menuAccess.js";

test("master admins can manage every stall", () => {
  assert.equal(canManageMenuStall({ role: "admin" }, 1), true);
  assert.equal(canManageMenuStall({ role: "admin" }, 2), true);
});

test("stall admins can manage only their assigned stall", () => {
  const stallAdmin = { role: "stall_admin", stall_id: 1 };
  assert.equal(canManageMenuStall(stallAdmin, 1), true);
  assert.equal(canManageMenuStall(stallAdmin, 2), false);
  assert.equal(canManageMenuStall({ role: "stall_admin" }, 1), false);
  assert.equal(canManageMenuStall({ role: "stall_admin", stall_id: null }, 0), false);
});

test("staff and customers cannot manage stalls", () => {
  assert.equal(canManageMenuStall({ role: "staff", stall_id: 1 }, 1), false);
  assert.equal(canManageMenuStall({ role: "customer" }, 1), false);
});
