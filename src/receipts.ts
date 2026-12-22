import type { Db, Order, Owner, Payment, Store } from "./db.js";
import { orderView } from "./domain.js";
import type { Mailer } from "./mail.js";

export type ReceiptLocale = "pt" | "en" | "es";

export const RECEIPT_LOCALES: ReceiptLocale[] = ["pt", "en", "es"];

const LOCALE_TAG: Record<ReceiptLocale, string> = { pt: "pt-BR", en: "en-US", es: "es-ES" };

const STATUSES: Record<ReceiptLocale, Record<string, string>> = {
  pt: { novo: "novo", confirmado: "confirmado", separando: "separando", entregue: "entregue", cancelado: "cancelado", pendente: "pendente", pago: "pago" },
  en: { novo: "new", confirmado: "confirmed", separando: "picking", entregue: "delivered", cancelado: "canceled", pendente: "pending", pago: "paid" },
  es: { novo: "nuevo", confirmado: "confirmado", separando: "preparando", entregue: "entregado", cancelado: "cancelado", pendente: "pendiente", pago: "pagado" },
};
const statusLabel = (locale: ReceiptLocale, value: string): string => STATUSES[locale][value] ?? value;

const LABELS: Record<ReceiptLocale, Record<string, string>> = {
  pt: {
    title: "Recibo", store: "Loja", order: "Pedido", customer: "Cliente", contact: "Contato",
    issued: "Emitido em", items: "Itens", total: "Total", paid: "Pago", balance: "Saldo",
    payments: "Pagamentos", noPayments: "Nenhum pagamento registrado.", status: "Estado",
    source: "Origem", sourcePanel: "painel", sourceMcp: "assistente (MCP)",
  },
  en: {
    title: "Receipt", store: "Store", order: "Order", customer: "Customer", contact: "Contact",
    issued: "Issued at", items: "Items", total: "Total", paid: "Paid", balance: "Balance",
    payments: "Payments", noPayments: "No payments recorded.", status: "Status",
    source: "Source", sourcePanel: "panel", sourceMcp: "assistant (MCP)",
  },
  es: {
    title: "Recibo", store: "Tienda", order: "Pedido", customer: "Cliente", contact: "Contacto",
    issued: "Emitido el", items: "Ítems", total: "Total", paid: "Pagado", balance: "Saldo",
    payments: "Pagos", noPayments: "Ningún pago registrado.", status: "Estado",
    source: "Origen", sourcePanel: "panel", sourceMcp: "asistente (MCP)",
  },
};

export interface ReceiptPayment {
  id: string; provider: string; amountCents: number; amount: string;
  installments: number; status: string; createdAt: string;
}

export interface Receipt {
  locale: ReceiptLocale;
  code: string;
  subject: string;
  issuedAt: string;
  store: { name: string; description: string; currency: string };
  order: {
    code: string; status: string; source: string; createdAt: string;
    customerName: string; customerContact: string;
    totalCents: number; paidCents: number; balanceCents: number;
    items: { sku: string; name: string; qty: number; unitCents: number; subtotalCents: number }[];
  };
  payments: ReceiptPayment[];
  text: string;
}

export function normalizeLocale(value: unknown): ReceiptLocale {
  return value === "en" || value === "es" || value === "pt" ? value : "pt";
}

export function buildReceipt(db: Db, store: Store, order: Order, locale: ReceiptLocale = "pt"): Receipt {
  const labels = LABELS[locale];
  const tag = LOCALE_TAG[locale];
  const fmt = (cents: number): string =>
    new Intl.NumberFormat(tag, { style: "currency", currency: store.currency }).format(cents / 100);
  const dateFmt = (iso: string): string =>
    new Intl.DateTimeFormat(tag, { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
  const view = orderView(db, order) as {
    code: string; status: string; source: string; createdAt: string;
    customerName: string; customerContact: string;
    totalCents: number; paidCents: number; balanceCents: number;
    items: { sku: string; name: string; qty: number; unitCents: number; subtotalCents: number }[];
  };
  const rows = db.all<Payment>(
    "SELECT id, order_id AS orderId, store_id AS storeId, provider, amount_cents AS amountCents, installments, status, checkout_url AS checkoutUrl, pix_code AS pixCode, external_id AS externalId, created_at AS createdAt FROM payments WHERE store_id = ? AND order_id = ? ORDER BY created_at ASC",
    store.id, order.id,
  );
  const payments: ReceiptPayment[] = rows.map((p) => ({
    id: p.id, provider: p.provider, amountCents: p.amountCents, amount: fmt(p.amountCents),
    installments: p.installments, status: p.status, createdAt: p.createdAt,
  }));
  const issuedAt = new Date().toISOString();
  const lines: string[] = [
    `SELPA — ${labels.title.toUpperCase()} ${order.code.replace("#", "")}`,
    `${labels.store}: ${store.name}`,
    `${labels.order}: ${order.code}`,
    `${labels.customer}: ${view.customerName}`,
  ];
  if (view.customerContact) lines.push(`${labels.contact}: ${view.customerContact}`);
  lines.push(`${labels.issued}: ${dateFmt(issuedAt)}`);
  lines.push(`${labels.status}: ${statusLabel(locale, view.status)}`);
  lines.push(`${labels.source}: ${view.source === "mcp" ? labels.sourceMcp : labels.sourcePanel}`);
  lines.push("");
  lines.push(`${labels.items}:`);
  for (const item of view.items) {
    lines.push(`  ${item.qty}x ${item.name} (${item.sku}) — ${fmt(item.unitCents)} = ${fmt(item.subtotalCents)}`);
  }
  lines.push("");
  lines.push(`${labels.total}: ${fmt(view.totalCents)}`);
  lines.push(`${labels.paid}: ${fmt(view.paidCents)}`);
  lines.push(`${labels.balance}: ${fmt(view.balanceCents)}`);
  lines.push("");
  lines.push(`${labels.payments}:`);
  if (!payments.length) lines.push(`  ${labels.noPayments}`);
  for (const payment of payments) {
    lines.push(`  ${payment.provider} ${payment.amount} (${payment.installments}x) — ${statusLabel(locale, payment.status)} — ${dateFmt(payment.createdAt)}`);
  }
  const receipt: Receipt = {
    locale, code: `REC-${order.code.replace("#", "")}`,
    subject: receiptSubject(store.name, order.code, locale), issuedAt,
    store: { name: store.name, description: store.description, currency: store.currency },
    order: {
      code: view.code, status: view.status, source: view.source, createdAt: view.createdAt,
      customerName: view.customerName, customerContact: view.customerContact,
      totalCents: view.totalCents, paidCents: view.paidCents, balanceCents: view.balanceCents,
      items: view.items.map((i) => ({
        sku: i.sku, name: i.name, qty: i.qty, unitCents: i.unitCents, subtotalCents: i.subtotalCents,
      })),
    },
    payments,
    text: lines.join("\n"),
  };
  return receipt;
}

export function receiptSubject(storeName: string, orderCode: string, locale: ReceiptLocale = "pt"): string {
  const base: Record<ReceiptLocale, string> = {
    pt: `Recibo do pedido ${orderCode} — ${storeName}`,
    en: `Receipt for order ${orderCode} — ${storeName}`,
    es: `Recibo del pedido ${orderCode} — ${storeName}`,
  };
  return base[locale];
}

export interface ReceiptMailResult { sent: boolean; to: string; error?: string }

/** Envia o recibo por e-mail pelo provedor configurado e devolve o resultado honesto, sem derrubar a cobrança. */
export async function sendReceiptMail(
  db: Db, mailer: Mailer, store: Store, order: Order, locale: ReceiptLocale = "pt", to?: string,
): Promise<ReceiptMailResult> {
  const owner = db.get<Owner>(
    "SELECT id, name, email, password_hash AS passwordHash, created_at AS createdAt FROM owners WHERE id = ?",
    store.ownerId,
  );
  const recipient = (to ?? owner?.email ?? order.customerContact ?? "").trim();
  if (!recipient) return { sent: false, to: "", error: "Nenhum destinatário disponível para o recibo." };
  const receipt = buildReceipt(db, store, order, locale);
  try {
    await mailer.send(recipient, receiptSubject(store.name, order.code, locale), receipt.text);
    return { sent: true, to: recipient };
  } catch (err) {
    return { sent: false, to: recipient, error: err instanceof Error ? err.message : "Falha no envio do e-mail." };
  }
}

/** Envia o recibo ao dono da loja quando um pagamento é confirmado; best-effort. */
export async function sendPaidReceiptMail(
  db: Db, mailer: Mailer, paymentId: string, locale: ReceiptLocale = "pt",
): Promise<ReceiptMailResult> {
  const payment = db.get<Payment>(
    "SELECT id, order_id AS orderId, store_id AS storeId, provider, amount_cents AS amountCents, installments, status, checkout_url AS checkoutUrl, pix_code AS pixCode, external_id AS externalId, created_at AS createdAt FROM payments WHERE id = ?",
    paymentId,
  );
  if (!payment) return { sent: false, to: "", error: "Cobrança não encontrada." };
  const store = db.get<Store>(
    "SELECT id, owner_id AS ownerId, name, slug, description, logo, photo, currency, created_at AS createdAt FROM stores WHERE id = ?",
    payment.storeId,
  );
  const order = db.get<Order>(
    "SELECT id, store_id AS storeId, code, customer_name AS customerName, customer_contact AS customerContact, status, source, total_cents AS totalCents, paid_cents AS paidCents, idempotency_key AS idempotencyKey, created_at AS createdAt FROM orders WHERE id = ?",
    payment.orderId,
  );
  if (!store || !order) return { sent: false, to: "", error: "Pedido ou loja não encontrados." };
  return sendReceiptMail(db, mailer, store, order, locale);
}
