import test from "node:test";
import assert from "node:assert/strict";
import { canDemoteMasterAdmin, parseManagedAccountUpdate } from "./accountAccess.js";

test("managed account roles require stalls except for master admins", () => {
  assert.deepEqual(parseManagedAccountUpdate({ role: "admin", stallId: 3 }), {
    role: "admin",
    stallId: null,
  });
  assert.deepEqual(parseManagedAccountUpdate({ role: "stall_admin", stallId: "2" }), {
    role: "stall_admin",
    stallId: 2,
  });
  assert.deepEqual(parseManagedAccountUpdate({ role: "staff", stallId: 1 }), {
    role: "staff",
    stallId: 1,
  });
  assert.equal(parseManagedAccountUpdate({ role: "customer", stallId: 1 }), null);
  assert.equal(parseManagedAccountUpdate({ role: "staff", stallId: null }), null);
});

test("the last master admin cannot be demoted", () => {
  assert.equal(canDemoteMasterAdmin(1), false);
  assert.equal(canDemoteMasterAdmin(2), true);
});
