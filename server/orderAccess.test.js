import test from "node:test";
import assert from "node:assert/strict";
import { aggregateStallOrderStatuses, canAccessOrderStall } from "./orderAccess.js";

test("master admins can access every stall queue", () => {
  assert.equal(canAccessOrderStall({ role: "admin" }, 1), true);
  assert.equal(canAccessOrderStall({ role: "admin" }, 2), true);
});

test("staff and stall admins can access only their assigned queue", () => {
  for (const role of ["staff", "stall_admin"]) {
    assert.equal(canAccessOrderStall({ role, stall_id: 1 }, 1), true);
    assert.equal(canAccessOrderStall({ role, stall_id: 1 }, 2), false);
    assert.equal(canAccessOrderStall({ role, stall_id: null }, 0), false);
  }
  assert.equal(canAccessOrderStall({ role: "customer", stall_id: 1 }, 1), false);
});

test("global order status reflects the active stall queues", () => {
  assert.equal(aggregateStallOrderStatuses(["Preparing", "Ready for pickup"]), "Preparing");
  assert.equal(aggregateStallOrderStatuses(["Ready for pickup", "Completed"]), "Ready for pickup");
  assert.equal(aggregateStallOrderStatuses(["Completed", "Cancelled"]), "Completed");
  assert.equal(aggregateStallOrderStatuses(["Cancelled", "Cancelled"]), "Cancelled");
  assert.equal(aggregateStallOrderStatuses([]), null);
});
