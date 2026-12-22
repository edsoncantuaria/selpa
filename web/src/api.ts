export interface StoreInfo {
  id: string; name: string; slug: string; description: string;
  logo: string; photo: string; currency: string;
}
export interface Product {
  id: string; sku: string; name: string; description: string; priceCents: number;
  stock: number; category: string | null; categoryId: string | null; photo: string; active: boolean;
}
export interface Category { id: string; name: string }
export interface OrderItem { id: string; name: string; sku: string; qty: number; unitCents: number; subtotalCents: number }
export interface Order {
  id: string; code: string; customerName: string; customerContact: string; status: string;
  source: string; totalCents: number; paidCents: number; balanceCents: number; createdAt: string; items: OrderItem[];
}
export interface McpKeyInfo { id: string; name: string; scopes: string; revokedAt: string | null; lastUsedAt: string | null; createdAt: string }
export interface AuditRow { id: string; tool: string; ok: number; detail: string; durationMs: number; createdAt: string; keyName: string | null }
export interface ReceiptInfo {
  locale: "pt" | "en" | "es"; code: string; subject: string; issuedAt: string;
  store: { name: string; description: string; currency: string };
  order: { code: string; status: string; source: string; createdAt: string; customerName: string; customerContact: string; totalCents: number; paidCents: number; balanceCents: number; items: { sku: string; name: string; qty: number; unitCents: number; subtotalCents: number }[] };
  payments: { id: string; provider: string; amountCents: number; installments: number; status: string; createdAt: string }[];
  text: string;
}
export interface Payment { id: string; orderId: string; provider: string; amountCents: number; installments: number; status: string; checkoutUrl: string; pixCode: string; createdAt: string }
export interface ToastAction { label: string; onClick: () => void }
export type NotifyFn = (msg: string, action?: ToastAction) => void;

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-Selpa-Locale": localStorage.getItem("selpa-locale") ?? "en",
      ...(options.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new Error(data.error ?? "Request failed.");
  return data;
}

export const money = (cents: number, currency = "BRL", locale = "pt-BR"): string =>
  new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);

/** Aceita "1.234,50" e "1,234.50": o último separador seguido de 1 ou 2 dígitos é o decimal. */
export const parseMoney = (value: string): number => {
  const clean = value.replace(/[^\d,.]/g, "");
  const decimal = /[.,](\d{1,2})$/.exec(clean);
  const whole = (decimal ? clean.slice(0, decimal.index) : clean).replace(/[.,]/g, "");
  if (!whole && !decimal) return 0;
  return Number(whole || "0") * 100 + Number((decimal?.[1] ?? "").padEnd(2, "0"));
};

export const providerName = (provider: string): string =>
  ({ pix: "Pix", stripe: "Stripe", mercadopago: "Mercado Pago" })[provider] ?? provider;
