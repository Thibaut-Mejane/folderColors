export async function renderInvoice(orderId: string): Promise<Uint8Array> {
  const text = `Invoice for order ${orderId}\nThank you for shopping at Acme.`;
  return new TextEncoder().encode(text);
}
