import { createHmac } from "node:crypto";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Db } from "../src/db.js";
import { createHttpServer } from "../src/app.js";
import { authenticateKey } from "../src/domain.js";
import { createMcpServer } from "../src/mcp.js";
import { buildReceipt, sendReceiptMail } from "../src/receipts.js";
import { smtpMailer, type Mailer } from "../src/mail.js";

const sentMail: { to: string; text: string }[] = [];
const mailer: Mailer = { async send(to, _subject, text) { sentMail.push({ to, text }); } };
const db = new Db(":memory:");
const stripeCalls: string[] = [];
const fetchDouble: typeof fetch = async (input, init) => {
  const url = String(input);
  stripeCalls.push(url);
  if (url.includes("api.stripe.com")) {
    expect(String(init?.body)).toContain("installments");
    return Response.json({ id: "cs_test_1", url: "https://checkout.example/cs_test_1" });
  }
  if (url.includes("api.mercadopago.com/checkout")) {
    return Response.json({ id: "pref_1", init_point: "https://mp.example/pref_1" });
  }
  if (url.includes("api.mercadopago.com/v1/payments")) {
    return Response.json({ status: "approved", external_reference: mpPaymentId });
  }
  throw new Error(`fetch inesperado: ${url}`);
};
let mpPaymentId = "";

const server = createHttpServer({
  db, mailer, fetchFn: fetchDouble,
  paymentEnv: { pixKey: "loja@exemplo.com.br", pixCity: "SAO PAULO", stripeSecretKey: "sk_test_double", mercadoPagoToken: "mp_double", appUrl: "http://localhost" },
});
let base = "";
let cookie = "";
let productId = "";
let mcpToken = "";
let readOnlyToken = "";

async function call(path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; data: Record<string, never> }> {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Cookie: cookie, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0] ?? cookie;
  return { status: res.status, data: (await res.json().catch(() => ({}))) as Record<string, never> };
}

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); });

describe("conta, loja e catálogo", () => {
  it("registro cria conta e loja com sessão HttpOnly", async () => {
    const res = await fetch(`${base}/api/auth/register`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Lia", email: "lia@exemplo.com", password: "senha-forte-1", storeName: "Loja da Lia" }),
    });
    expect(res.status).toBe(201);
    expect(res.headers.get("set-cookie")).toContain("HttpOnly");
    cookie = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const me = await call("/api/me");
    expect((me.data as { store: { name: string } }).store.name).toBe("Loja da Lia");
  });

  it("senha errada não entra e rota protegida exige sessão", async () => {
    const bad = await fetch(`${base}/api/auth/login`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "lia@exemplo.com", password: "errada-errada" }),
    });
    expect(bad.status).toBe(401);
    const anon = await fetch(`${base}/api/products`);
    expect(anon.status).toBe(401);
  });

  it("categoria, produto com foto e SKU único", async () => {
    const cat = await call("/api/categories", "POST", { name: "Mercearia" });
    const categoryId = (cat.data as { category: { id: string } }).category.id;
    const photo = "data:image/png;base64,iVBORw0KGgo=";
    const created = await call("/api/products", "POST", {
      sku: "CAF-500", name: "Café em grãos 500 g", description: "Torra média",
      priceCents: 4990, stock: 10, categoryId, photo, active: true,
    });
    expect(created.status).toBe(201);
    productId = (created.data as { product: { id: string } }).product.id;
    const duplicate = await call("/api/products", "POST", {
      sku: "CAF-500", name: "Outro", description: "", priceCents: 100, stock: 1, categoryId: null, photo: "", active: true,
    });
    expect(duplicate.status).toBe(409);
  });

  it("recuperação envia e-mail pelo dublê e troca a senha", async () => {
    await call("/api/auth/forgot", "POST", { email: "lia@exemplo.com" });
    const link = /reset=([\w-]+)/.exec(sentMail[0]?.text ?? "");
    expect(link?.[1]).toBeTruthy();
    const reset = await call("/api/auth/reset", "POST", { token: link?.[1], password: "nova-senha-2" });
    expect(reset.status).toBe(200);
    const login = await fetch(`${base}/api/auth/login`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "lia@exemplo.com", password: "nova-senha-2" }),
    });
    expect(login.status).toBe(200);
    cookie = (login.headers.get("set-cookie") ?? "").split(";")[0] ?? cookie;
  });
});

describe("servidor MCP com cliente real", () => {
  it("gera chaves com escopo e o hash não guarda o token", async () => {
    const full = await call("/api/mcp-keys", "POST", { name: "assistente", scopes: ["catalog:read", "orders:read", "orders:write"] });
    mcpToken = (full.data as { token: string }).token;
    expect(mcpToken.startsWith("selpa_mcp_")).toBe(true);
    const row = db.get<{ tokenHash: string }>("SELECT token_hash AS tokenHash FROM mcp_keys LIMIT 1");
    expect(row?.tokenHash).not.toContain(mcpToken);
    const ro = await call("/api/mcp-keys", "POST", { name: "só leitura", scopes: ["catalog:read"] });
    readOnlyToken = (ro.data as { token: string }).token;
  });

  async function mcpClient(tokenValue: string): Promise<Client> {
    const client = new Client({ name: "teste-selpa", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
      requestInit: { headers: { Authorization: `Bearer ${tokenValue}` } },
    });
    await client.connect(transport);
    return client;
  }

  it("tools, resources e prompts respondem pelo transporte HTTP", async () => {
    const client = await mcpClient(mcpToken);
    const tools = await client.listTools();
    expect(tools.tools.map((t) => t.name)).toContain("prepare_order");
    const found = await client.callTool({ name: "search_products", arguments: { query: "café" } });
    expect(JSON.stringify(found.content)).toContain("CAF-500");
    const catalog = await client.readResource({ uri: "selpa://catalog" });
    expect(JSON.stringify(catalog.contents)).toContain("Café em grãos");
    const prompt = await client.getPrompt({ name: "montar_pedido", arguments: { need: "café" } });
    expect(JSON.stringify(prompt.messages)).toContain("prepare_order");
    await client.close();
  });

  it("pedido exige confirmação, baixa estoque e é idempotente", async () => {
    const client = await mcpClient(mcpToken);
    const prepared = await client.callTool({
      name: "prepare_order",
      arguments: { customer_name: "Rui", items: [{ product: "CAF-500", qty: 2 }] },
    });
    const preparedText = JSON.stringify(prepared.content);
    const tokenMatch = /cfm_[\w-]+/.exec(preparedText);
    expect(tokenMatch?.[0]).toBeTruthy();
    expect(preparedText).toContain("aguardando_confirmacao");
    // Ainda não criou: estoque intacto.
    expect(db.get<{ stock: number }>("SELECT stock FROM products WHERE id = ?", productId)?.stock).toBe(10);

    const confirmed = await client.callTool({
      name: "confirm_order",
      arguments: { confirmation_token: tokenMatch?.[0], idempotency_key: "pedido-rui-1" },
    });
    expect(JSON.stringify(confirmed.content)).toContain("#1001");
    expect(db.get<{ stock: number }>("SELECT stock FROM products WHERE id = ?", productId)?.stock).toBe(8);

    const repeated = await client.callTool({
      name: "confirm_order",
      arguments: { confirmation_token: tokenMatch?.[0], idempotency_key: "pedido-rui-1" },
    });
    expect(JSON.stringify(repeated.content)).toContain("ja_criado");
    expect(db.get<{ n: number }>("SELECT COUNT(*) AS n FROM orders")?.n).toBe(1);

    const orderResource = await client.readResource({ uri: "selpa://orders/1001" });
    expect(JSON.stringify(orderResource.contents)).toContain("Rui");
    await client.close();
  });

  it("escopo de leitura não monta pedido e a chamada fica auditada", async () => {
    const client = await mcpClient(readOnlyToken);
    const denied = await client.callTool({
      name: "prepare_order",
      arguments: { customer_name: "Rui", items: [{ product: "CAF-500", qty: 1 }] },
    });
    expect(denied.isError).toBe(true);
    expect(JSON.stringify(denied.content)).toContain("orders:write");
    await client.close();
    const audit = await call("/api/mcp-audit");
    const rows = (audit.data as { audit: { tool: string; ok: number }[] }).audit;
    expect(rows.some((r) => r.tool === "prepare_order" && r.ok === 0)).toBe(true);
    expect(rows.some((r) => r.tool === "confirm_order" && r.ok === 1)).toBe(true);
  });

  it("chave inválida e chave revogada são recusadas", async () => {
    const bad = await fetch(`${base}/mcp`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer selpa_mcp_errada" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(bad.status).toBe(401);
    const keys = await call("/api/mcp-keys");
    const roKey = (keys.data as { keys: { id: string; name: string }[] }).keys.find((k) => k.name === "só leitura");
    await call(`/api/mcp-keys/${roKey?.id}`, "DELETE");
    const revoked = await fetch(`${base}/mcp`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${readOnlyToken}` },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(revoked.status).toBe(401);
  });

  it("o mesmo servidor responde por transporte em memória (base do stdio)", async () => {
    const found = authenticateKey(db, mcpToken);
    expect(found).toBeTruthy();
    if (!found) return;
    const serverSide = createMcpServer(db, found.store, found.key);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "teste-stdio", version: "1.0.0" });
    await Promise.all([serverSide.connect(serverTransport), client.connect(clientTransport)]);
    const product = await client.callTool({ name: "get_product", arguments: { ref: "CAF-500" } });
    expect(JSON.stringify(product.content)).toContain("4990");
    await client.close();
  });
});

describe("pedidos do painel e cobrança", () => {
  let orderId = "";
  it("pedido do painel baixa estoque e cancelar devolve", async () => {
    const created = await call("/api/orders", "POST", {
      customerName: "Marta", customerContact: "", items: [{ productId, qty: 3 }],
    });
    expect(created.status).toBe(201);
    orderId = (created.data as { order: { id: string } }).order.id;
    expect(db.get<{ stock: number }>("SELECT stock FROM products WHERE id = ?", productId)?.stock).toBe(5);
    const noStock = await call("/api/orders", "POST", {
      customerName: "Marta", customerContact: "", items: [{ productId, qty: 99 }],
    });
    expect(noStock.status).toBe(409);
  });

  it("Pix parcial gera código BR Code válido", async () => {
    const payment = await call(`/api/orders/${orderId}/payments`, "POST", {
      provider: "pix", amountCents: 5000, installments: 1,
    });
    expect(payment.status).toBe(201);
    const code = (payment.data as { payment: { pixCode: string } }).payment.pixCode;
    expect(code).toContain("br.gov.bcb.pix");
    expect(code).toContain("50.00");
    const tooMuch = await call(`/api/orders/${orderId}/payments`, "POST", {
      provider: "pix", amountCents: 999999, installments: 1,
    });
    expect(tooMuch.status).toBe(400);
    const badInstallments = await call(`/api/orders/${orderId}/payments`, "POST", {
      provider: "pix", amountCents: 5000, installments: 13,
    });
    expect(badInstallments.status).toBe(400);
  });

  it("Stripe parcelado usa o dublê e webhook assinado quita uma vez", async () => {
    const payment = await call(`/api/orders/${orderId}/payments`, "POST", {
      provider: "stripe", amountCents: 9970, installments: 3,
    });
    expect(payment.status).toBe(201);
    const paymentId = (payment.data as { payment: { id: string } }).payment.id;
    expect(stripeCalls.some((u) => u.includes("api.stripe.com"))).toBe(true);

    process.env.STRIPE_WEBHOOK_SECRET = "whsec_double";
    const payload = JSON.stringify({
      id: "evt_1", type: "checkout.session.completed",
      data: { object: { metadata: { payment_id: paymentId } } },
    });
    const ts = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", "whsec_double").update(`${ts}.${payload}`).digest("hex");
    const hook = await fetch(`${base}/api/webhooks/stripe`, {
      method: "POST", headers: { "Content-Type": "application/json", "stripe-signature": `t=${ts},v1=${signature}` }, body: payload,
    });
    expect(hook.status).toBe(200);
    const again = await fetch(`${base}/api/webhooks/stripe`, {
      method: "POST", headers: { "Content-Type": "application/json", "stripe-signature": `t=${ts},v1=${signature}` }, body: payload,
    });
    expect(again.status).toBe(200);
    const orders = await call("/api/orders");
    const order = (orders.data as { orders: { id: string; paidCents: number }[] }).orders.find((o) => o.id === orderId);
    expect(order?.paidCents).toBe(9970);
    const forged = await fetch(`${base}/api/webhooks/stripe`, {
      method: "POST", headers: { "Content-Type": "application/json", "stripe-signature": `t=${ts},v1=00` }, body: payload,
    });
    expect(forged.status).toBe(400);
  });

  it("Mercado Pago cria preferência e webhook assinado confirma", async () => {
    const created = await call("/api/orders", "POST", {
      customerName: "João", customerContact: "", items: [{ productId, qty: 1 }],
    });
    const mpOrderId = (created.data as { order: { id: string } }).order.id;
    const payment = await call(`/api/orders/${mpOrderId}/payments`, "POST", {
      provider: "mercadopago", amountCents: 4990, installments: 12,
    });
    expect(payment.status).toBe(201);
    mpPaymentId = (payment.data as { payment: { id: string } }).payment.id;

    process.env.MERCADOPAGO_WEBHOOK_SECRET = "mp_secret_double";
    const ts = "1700000000";
    const manifest = `id:pay_mp_1;request-id:req-1;ts:${ts};`;
    const signature = createHmac("sha256", "mp_secret_double").update(manifest).digest("hex");
    const hook = await fetch(`${base}/api/webhooks/mercadopago?data.id=pay_mp_1`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-signature": `ts=${ts},v1=${signature}`, "x-request-id": "req-1" },
      body: JSON.stringify({ id: 777, data: { id: "pay_mp_1" } }),
    });
    expect(hook.status).toBe(200);
    const orders = await call("/api/orders");
    const order = (orders.data as { orders: { id: string; paidCents: number }[] }).orders.find((o) => o.id === mpOrderId);
    expect(order?.paidCents).toBe(4990);
  });
});

describe("recibo, e-mail e isolamento entre lojas", () => {
  it("emite recibo com pagamentos e envia por e-mail pelo provedor", async () => {
    const orders = await call("/api/orders");
    const list = (orders.data as { orders: { id: string; code: string; totalCents: number; paidCents: number }[] }).orders;
    const target = list.find((o) => o.paidCents === 9970);
    expect(target).toBeTruthy();
    if (!target) return;
    const receipt = await call(`/api/orders/${target.id}/receipt?locale=en`);
    expect(receipt.status).toBe(200);
    const body = (receipt.data as { receipt: { code: string; locale: string; text: string; order: { paidCents: number; balanceCents: number }; payments: { status: string }[] } }).receipt;
    expect(body.locale).toBe("en");
    expect(body.code).toBe(`REC-${target.code.replace("#", "")}`);
    expect(body.order.paidCents).toBe(9970);
    expect(body.text).toContain("RECEIPT");
    expect(body.text).toContain("Paid");
    expect(body.text).toContain("Status: new");
    expect(body.payments.some((p) => p.status === "pago")).toBe(true);

    const before = sentMail.length;
    const sent = await call(`/api/orders/${target.id}/receipt/email`, "POST", { locale: "pt", to: "cliente@exemplo.com" });
    expect(sent.status).toBe(200);
    expect(sentMail.length).toBe(before + 1);
    expect(sentMail[before]?.to).toBe("cliente@exemplo.com");
    expect(sentMail[before]?.text).toContain(target.code);
    const invalid = await call(`/api/orders/${target.id}/receipt/email`, "POST", { to: "nao-e-email" });
    expect(invalid.status).toBe(400);
  });

  it("o webhook de pagamento confirmado dispara o recibo ao dono", async () => {
    expect(sentMail.some((m) => m.to === "lia@exemplo.com" && m.text.includes("SELPA — RECIBO"))).toBe(true);
  });

  it("sem SMTP configurado o envio do recibo falha de forma honesta", async () => {
    const saved = process.env.SMTP_HOST;
    delete process.env.SMTP_HOST;
    const store = db.get<{ id: string; ownerId: string; name: string; slug: string; description: string; logo: string; photo: string; currency: string; createdAt: string }>(
      "SELECT id, owner_id AS ownerId, name, slug, description, logo, photo, currency, created_at AS createdAt FROM stores LIMIT 1");
    const order = db.get<{ id: string; storeId: string; code: string; customerName: string; customerContact: string; status: string; source: string; totalCents: number; paidCents: number; idempotencyKey: string | null; createdAt: string }>(
      "SELECT id, store_id AS storeId, code, customer_name AS customerName, customer_contact AS customerContact, status, source, total_cents AS totalCents, paid_cents AS paidCents, idempotency_key AS idempotencyKey, created_at AS createdAt FROM orders LIMIT 1");
    expect(store && order).toBeTruthy();
    if (store && order) {
      const result = await sendReceiptMail(db, smtpMailer(), store, order, "pt");
      expect(result.sent).toBe(false);
      expect(result.error).toContain("SMTP_HOST");
      expect(buildReceipt(db, store, order, "es").text).toContain("RECIBO");
    }
    if (saved !== undefined) process.env.SMTP_HOST = saved;
  });

  it("cancelar preserva o valor pago, devolve estoque e encerra cobrança pendente", async () => {
    const created = await call("/api/orders", "POST", {
      customerName: "Bia", customerContact: "bia@exemplo.com", items: [{ productId, qty: 2 }],
    });
    expect(created.status).toBe(201);
    const orderId = (created.data as { order: { id: string; totalCents: number } }).order.id;
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_double";
    const charge = await call(`/api/orders/${orderId}/payments`, "POST", { provider: "pix", amountCents: 2000, installments: 1 });
    expect(charge.status).toBe(201);
    const pixPaymentId = (charge.data as { payment: { id: string } }).payment.id;
    const pending = await call(`/api/orders/${orderId}/payments`, "POST", { provider: "pix", amountCents: 1000, installments: 1 });
    expect(pending.status).toBe(201);
    const pendingId = (pending.data as { payment: { id: string } }).payment.id;
    // Quita parte via webhook assinado para exercitar a confirmação real.
    const stripeCharge = await call(`/api/orders/${orderId}/payments`, "POST", { provider: "stripe", amountCents: 4990, installments: 2 });
    const stripeId = (stripeCharge.data as { payment: { id: string } }).payment.id;
    const payload = JSON.stringify({ id: "evt_bia_1", type: "checkout.session.completed", data: { object: { metadata: { payment_id: stripeId } } } });
    const ts = Math.floor(Date.now() / 1000);
    const signature = createHmac("sha256", "whsec_double").update(`${ts}.${payload}`).digest("hex");
    const hook = await fetch(`${base}/api/webhooks/stripe`, {
      method: "POST", headers: { "Content-Type": "application/json", "stripe-signature": `t=${ts},v1=${signature}` }, body: payload,
    });
    expect(hook.status).toBe(200);
    const cancelled = await call(`/api/orders/${orderId}/status`, "PATCH", { status: "cancelado" });
    expect(cancelled.status).toBe(200);
    const view = (cancelled.data as { order: { status: string; paidCents: number; balanceCents: number } }).order;
    expect(view.status).toBe("cancelado");
    expect(view.paidCents).toBe(4990);
    expect(view.balanceCents).toBe(4990);
    const payments = db.all<{ id: string; status: string; amountCents: number }>("SELECT id, status, amount_cents AS amountCents FROM payments WHERE order_id = ?", orderId);
    expect(payments.find((p) => p.id === stripeId)?.status).toBe("pago");
    expect(payments.find((p) => p.id === pendingId)?.status).toBe("cancelado");
    expect(payments.find((p) => p.id === pixPaymentId)?.status).toBe("cancelado");
    expect(payments.find((p) => p.id === stripeId)?.amountCents).toBe(4990);
    const blocked = await call(`/api/orders/${orderId}/payments`, "POST", { provider: "pix", amountCents: 100, installments: 1 });
    expect(blocked.status).toBe(409);
  });

  it("outra loja não vê nem altera pedidos, recibos ou produtos", async () => {
    const reg = await fetch(`${base}/api/auth/register`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Nina", email: "nina@exemplo.com", password: "nina-senha-1", storeName: "Loja da Nina" }),
    });
    expect(reg.status).toBe(201);
    const otherCookie = (reg.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
    const orders = await call("/api/orders");
    const firstOrder = (orders.data as { orders: { id: string }[] }).orders[0];
    expect(firstOrder).toBeTruthy();
    if (!firstOrder) return;
    const apiAsNina = async (path: string, method = "GET", body?: unknown) => {
      const res = await fetch(`${base}${path}`, {
        method, headers: { "Content-Type": "application/json", Cookie: otherCookie },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: res.status, data: (await res.json().catch(() => ({}))) as Record<string, unknown> };
    };
    expect((await apiAsNina("/api/orders")).status).toBe(200);
    expect((await apiAsNina("/api/orders")).data).toEqual({ orders: [] });
    expect((await apiAsNina("/api/products")).data).toEqual({ products: [] });
    expect((await apiAsNina(`/api/orders/${firstOrder.id}/receipt`)).status).toBe(404);
    expect((await apiAsNina(`/api/orders/${firstOrder.id}/status`, "PATCH", { status: "cancelado" })).status).toBe(404);
    expect((await apiAsNina(`/api/orders/${firstOrder.id}/receipt/email`, "POST", {})).status).toBe(404);
    const own = await apiAsNina("/api/products", "POST", {
      sku: "NIN-01", name: "Produto da Nina", description: "", priceCents: 1000, stock: 2, categoryId: null, photo: "", active: true,
    });
    expect(own.status).toBe(201);
    // A Selpa original não enxerga o produto da outra loja no catálogo.
    const mine = await call("/api/products");
    expect((mine.data as { products: { sku: string }[] }).products.some((p) => p.sku === "NIN-01")).toBe(false);
  });

  it("exporta os dados só da própria loja, sem senha nem chaves", async () => {
    const res = await call("/api/export");
    expect(res.status).toBe(200);
    const text = JSON.stringify(res.data);
    expect(text).toContain("Loja da Lia");
    expect(text).not.toContain("NIN-01");
    expect(text).not.toMatch(/passwordHash|tokenHash|scrypt:/);
    expect((await fetch(`${base}/api/export`)).status).toBe(401);
  });
});

describe("confirmação de Pix, reabertura e idioma das respostas", () => {
  async function newOrder(qty: number): Promise<string> {
    const res = await call("/api/orders", "POST", { customerName: "Caio", items: [{ productId: productId, qty }] });
    expect(res.status).toBe(201);
    return (res.data as { order: { id: string } }).order.id;
  }
  const stock = (): number => db.get<{ stock: number }>("SELECT stock FROM products WHERE id = ?", productId)?.stock ?? -1;

  it("Pix pendente é confirmado uma vez, entra no saldo e dispara o recibo", async () => {
    const orderId = await newOrder(1);
    const charge = await call(`/api/orders/${orderId}/payments`, "POST", { provider: "pix", amountCents: 1000, installments: 1 });
    const payId = (charge.data as { payment: { id: string } }).payment.id;
    const before = sentMail.length;
    expect((await call(`/api/payments/${payId}/confirm`, "POST", {})).status).toBe(200);
    expect(sentMail.length).toBe(before + 1);
    expect(db.get<{ paid: number }>("SELECT paid_cents AS paid FROM orders WHERE id = ?", orderId)?.paid).toBe(1000);
    expect((await call(`/api/payments/${payId}/confirm`, "POST", {})).status).toBe(409);
    expect((await call(`/api/payments/${payId}/cancel`, "POST", {})).status).toBe(409);
  });

  it("cobrança de outro provedor não se confirma à mão, mas pode ser cancelada", async () => {
    const orderId = await newOrder(1);
    const charge = await call(`/api/orders/${orderId}/payments`, "POST", { provider: "stripe", amountCents: 1000, installments: 2 });
    const payId = (charge.data as { payment: { id: string } }).payment.id;
    expect((await call(`/api/payments/${payId}/confirm`, "POST", {})).status).toBe(409);
    expect((await call(`/api/payments/${payId}/cancel`, "POST", {})).status).toBe(200);
  });

  it("reabrir um cancelado reserva o estoque de novo, sem devolver duas vezes", async () => {
    const start = stock();
    const orderId = await newOrder(1);
    for (const status of ["cancelado", "novo", "cancelado"]) {
      expect((await call(`/api/orders/${orderId}/status`, "PATCH", { status })).status).toBe(200);
    }
    expect(stock()).toBe(start);
  });

  it("erros saem no idioma pedido e categoria de fora da loja é recusada", async () => {
    const res = await call("/api/products", "POST", { sku: "X-1", name: "X", priceCents: 100, stock: 1, categoryId: "cat_alheia" }, { "x-selpa-locale": "en" });
    expect(res.status).toBe(404);
    expect((res.data as { error: string }).error).toBe("Category not found.");
    const short = await call("/api/orders", "POST", { customerName: "Caio", items: [{ productId, qty: 999 }] }, { "x-selpa-locale": "es" });
    expect((short.data as { error: string }).error).toMatch(/^Stock insuficiente de /);
  });
});
