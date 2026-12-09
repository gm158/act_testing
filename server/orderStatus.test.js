import test from "node:test";
import assert from "node:assert/strict";
import { getCustomerOrderStatus } from "./orderStatus.js";

test("unpaid Xendit orders are shown as pending payment", () => {
  assert.equal(
    getCustomerOrderStatus({
      paymentMethod: "GCash (Xendit)",
      paymentStatus: "Pending",
      orderStatus: "Preparing",
    }),
    "Pending payment"
  );
});

test("paid Xendit and non-Xendit orders keep their fulfillment status", () => {
  assert.equal(
    getCustomerOrderStatus({
      paymentMethod: "GCash (Xendit)",
      paymentStatus: "Paid",
      orderStatus: "Preparing",
    }),
    "Preparing"
  );
  assert.equal(
    getCustomerOrderStatus({
      paymentMethod: "Cash",
      paymentStatus: "Pending",
      orderStatus: "Preparing",
    }),
    "Preparing"
  );
});
