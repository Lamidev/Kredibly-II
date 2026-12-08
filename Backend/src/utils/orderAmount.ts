/**
 * Returns the true merchant order value (product subtotal - discount + shipping),
 * excluding any buyer-paid Paystack checkout processing fee bundled into `totalAmount`.
 */
export function getOrderBaseAmount(order: {
  subtotal?: unknown;
  discountAmount?: unknown;
  shippingFee?: unknown;
  totalAmount?: unknown;
}): number {
  const subtotal = Number(order.subtotal ?? 0);
  if (subtotal > 0) {
    const discount = Number(order.discountAmount ?? 0);
    const shipping = Number(order.shippingFee ?? 0);
    return Math.round((Math.max(0, subtotal - discount) + shipping) * 100) / 100;
  }
  return Math.round(Number(order.totalAmount ?? 0) * 100) / 100;
}
