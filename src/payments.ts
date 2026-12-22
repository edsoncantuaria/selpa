import type { Db, Order, Payment, Store } from "./db.js";
import { HttpError, id, nowIso, pixCode } from "./util.js";

export type FetchFn = typeof fetch;

export interface PaymentEnv {
  pixKey?: string; pixCity?: string;
  stripeSecretKey?: string; mercadoPagoToken?: string; appUrl?: string;
}

export function paymentEnvFromProcess(): PaymentEnv {
  return {
    pixKey: process.env.PIX_KEY, pixCity: process.env.PIX_CITY,
    stripeSecretKey: process.env.STRIPE_SECRET_KEY,
    mercadoPagoToken: process.env.MERCADOPAGO_ACCESS_TOKEN,
    appUrl: process.env.APP_URL,
  };
}

export async function createPayment(
  db: Db, store: Store, order: Order, provider: string,
  amountCents: number, installments: number, env: PaymentEnv, fetchFn: FetchFn,
): Promise<Payment> {
  if (order.status === "cancelado") throw new HttpError(409, "Pedido cancelado não aceita nova cobrança.");
  if (!Number.isInteger(installments) || installments < 1 || installments > 12) {
    throw new HttpError(400, "Parcelamento de 1 a 12 vezes.");
  }
  const balance = order.totalCents - order.paidCents;
  if (balance <= 0) throw new HttpError(409, "Este pedido já está quitado.");
  if (!Number.isInteger(amountCents) || amountCents < 100 || amountCents > balance) {
    throw new HttpError(400, "O valor precisa ser de pelo menos 1,00 na moeda da loja e no máximo o saldo do pedido. Cobrança parcial permitida.");
  }
  const payment: Payment = {
    id: id("pay"), orderId: order.id, storeId: store.id, provider,
    amountCents, installments, status: "pendente", checkoutUrl: "", pixCode: "",
    externalId: "", createdAt: nowIso(),
  };
  if (provider === "pix") {
    if (store.currency !== "BRL") throw new HttpError(409, "Pix cobra apenas em BRL. Escolha outra forma de cobrança.");
    if (!env.pixKey) throw new HttpError(503, "Pix ainda não configurado: defina PIX_KEY no servidor.");
    payment.pixCode = pixCode(env.pixKey, store.name, env.pixCity ?? "SAO PAULO", amountCents, payment.id);
  } else if (provider === "stripe") {
    if (!env.stripeSecretKey) throw new HttpError(503, "Stripe ainda não configurado: defina STRIPE_SECRET_KEY no servidor.");
    const base = env.appUrl ?? "http://localhost:4173";
    const form = new URLSearchParams({
      mode: "payment",
      success_url: `${base}/?pagamento=ok`,
      cancel_url: `${base}/?pagamento=cancelado`,
      "line_items[0][price_data][currency]": store.currency.toLowerCase(),
      "line_items[0][price_data][product_data][name]": `${store.name} — pedido ${order.code}`,
      "line_items[0][price_data][unit_amount]": String(amountCents),
      "line_items[0][quantity]": "1",
      "metadata[payment_id]": payment.id,
      "metadata[order_id]": order.id,
    });
    if (installments > 1) form.set("payment_method_options[card][installments][enabled]", "true");
    const res = await fetchFn("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.stripeSecretKey}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    if (!res.ok) throw new HttpError(502, "A Stripe recusou a criação da cobrança. Confira a chave configurada.");
    const data = (await res.json()) as { id?: string; url?: string };
    payment.externalId = data.id ?? ""; payment.checkoutUrl = data.url ?? "";
  } else if (provider === "mercadopago") {
    if (!env.mercadoPagoToken) throw new HttpError(503, "Mercado Pago ainda não configurado: defina MERCADOPAGO_ACCESS_TOKEN no servidor.");
    const res = await fetchFn("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.mercadoPagoToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        items: [{ title: `${store.name} — pedido ${order.code}`, quantity: 1, currency_id: store.currency, unit_price: amountCents / 100 }],
        payment_methods: { installments },
        external_reference: payment.id,
        metadata: { payment_id: payment.id, order_id: order.id },
      }),
    });
    if (!res.ok) throw new HttpError(502, "O Mercado Pago recusou a criação da cobrança. Confira o token configurado.");
    const data = (await res.json()) as { id?: string; init_point?: string };
    payment.externalId = data.id ?? ""; payment.checkoutUrl = data.init_point ?? "";
  } else {
    throw new HttpError(400, "Forma de cobrança desconhecida.");
  }
  db.run(
    "INSERT INTO payments (id, order_id, store_id, provider, amount_cents, installments, status, checkout_url, pix_code, external_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    payment.id, payment.orderId, payment.storeId, payment.provider, payment.amountCents,
    payment.installments, payment.status, payment.checkoutUrl, payment.pixCode,
    payment.externalId, payment.createdAt,
  );
  return payment;
}

export function markPaymentPaid(db: Db, paymentId: string): boolean {
  const payment = db.get<Payment>(
    "SELECT id, order_id AS orderId, store_id AS storeId, provider, amount_cents AS amountCents, installments, status, checkout_url AS checkoutUrl, pix_code AS pixCode, external_id AS externalId, created_at AS createdAt FROM payments WHERE id = ?",
    paymentId,
  );
  if (!payment || payment.status !== "pendente") return false;
  db.tx(() => {
    db.run("UPDATE payments SET status = 'pago' WHERE id = ?", payment.id);
    db.run("UPDATE orders SET paid_cents = paid_cents + ? WHERE id = ?", payment.amountCents, payment.orderId);
  });
  return true;
}

function pendingPayment(db: Db, storeId: string, paymentId: string): { provider: string; amountCents: number; orderId: string } {
  const payment = db.get<{ provider: string; amountCents: number; orderId: string; status: string }>(
    "SELECT provider, amount_cents AS amountCents, order_id AS orderId, status FROM payments WHERE id = ? AND store_id = ?",
    paymentId, storeId,
  );
  if (!payment) throw new HttpError(404, "Cobrança não encontrada.");
  if (payment.status !== "pendente") throw new HttpError(409, "Esta cobrança não está mais pendente.");
  return payment;
}

/** Confirmação manual, só para Pix: os demais provedores confirmam por webhook assinado. */
export function confirmPix(db: Db, storeId: string, paymentId: string): void {
  const payment = pendingPayment(db, storeId, paymentId);
  if (payment.provider !== "pix") throw new HttpError(409, "Só cobranças Pix são confirmadas manualmente.");
  const order = db.get<{ balance: number }>("SELECT total_cents - paid_cents AS balance FROM orders WHERE id = ?", payment.orderId);
  if (!order || payment.amountCents > order.balance) throw new HttpError(409, "O valor passa do saldo do pedido. Cancele esta cobrança.");
  markPaymentPaid(db, paymentId);
}

export function cancelPayment(db: Db, storeId: string, paymentId: string): void {
  pendingPayment(db, storeId, paymentId);
  db.run("UPDATE payments SET status = 'cancelado' WHERE id = ?", paymentId);
}

export function recordWebhook(db: Db, provider: string, eventId: string): boolean {
  const existing = db.get<{ id: string }>("SELECT id FROM webhook_events WHERE provider = ? AND event_id = ?", provider, eventId);
  if (existing) return false;
  db.run("INSERT INTO webhook_events (id, provider, event_id, created_at) VALUES (?, ?, ?, ?)", id("whk"), provider, eventId, nowIso());
  return true;
}
