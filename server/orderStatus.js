export function getCustomerOrderStatus({ paymentMethod, paymentStatus, orderStatus }) {
  if (paymentMethod === "GCash (Xendit)" && paymentStatus === "Pending") {
    return "Pending payment";
  }
  return orderStatus;
}
