import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { Hono, type Context } from "hono";
import { getRequestListener } from "@hono/node-server";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { Db, type Owner, type Store } from "./db.js";
import {
  SCOPES, authenticateKey, createOrder, findProduct, getOrder, listOrders,
  orderView, prepareOrder, productView, searchProducts, setOrderStatus,
} from "./domain.js";
import { createMcpServer, MCP_CATALOG } from "./mcp.js";
import { cancelPayment, confirmPix, createPayment, markPaymentPaid, recordWebhook, type FetchFn, type PaymentEnv } from "./payments.js";
import {
  buildReceipt, normalizeLocale, sendPaidReceiptMail, sendReceiptMail,
} from "./receipts.js";
import type { Mailer } from "./mail.js";
import { requestLocale, resetMail, translate } from "./locale.js";
import {
  HttpError, RateLimiter, hashPassword, id, nowIso, sha256, slugify, token,
  verifyMpSignature, verifyPassword, verifyStripeSignature,
} from "./util.js";

export interface AppDeps {
  db: Db; mailer: Mailer; paymentEnv: PaymentEnv; fetchFn: FetchFn; staticDir?: string;
}

const OWNER_COLS = "id, name, email, password_hash AS passwordHash, created_at AS createdAt";
const STORE_COLS = "id, owner_id AS ownerId, name, slug, description, logo, photo, currency, created_at AS createdAt";
const PRODUCT_COLS = "id, store_id AS storeId, category_id AS categoryId, sku, name, description, price_cents AS priceCents, stock, photo, active, created_at AS createdAt";

const photoField = z.string().max(2_500_000).refine(
  (v) => v === "" || /^data:image\/(png|jpeg|webp);base64,/.test(v), "Foto inválida.");

export function createApp(deps: AppDeps): Hono {
  const { db } = deps;
  const app = new Hono();
  const authLimit = new RateLimiter(20, 15 * 60_000);
  const mcpLimit = new RateLimiter(240, 60_000);

  app.onError((err, c) => {
    const locale = requestLocale(c.req.header("x-selpa-locale"));
    if (err instanceof HttpError) return c.json({ error: translate(locale, err.message) }, err.status as 400);
    if (err instanceof z.ZodError) return c.json({ error: translate(locale, err.issues[0]?.message ?? "Dados inválidos.") }, 400);
    return c.json({ error: translate(locale, "A operação falhou no servidor. Tente novamente.") }, 500);
  });

  function sessionOwner(c: Context): { owner: Owner; store: Store } {
    const cookie = c.req.header("cookie") ?? "";
    const match = /(?:^|;\s*)selpa_session=([^;]+)/.exec(cookie);
    if (!match?.[1]) throw new HttpError(401, "Entre na sua conta para continuar.");
    const row = db.get<{ ownerId: string; expiresAt: string }>(
      "SELECT owner_id AS ownerId, expires_at AS expiresAt FROM sessions WHERE token_hash = ?", sha256(match[1]));
    if (!row || row.expiresAt < nowIso()) throw new HttpError(401, "Sua sessão expirou. Entre de novo.");
    const owner = db.get<Owner>(`SELECT ${OWNER_COLS} FROM owners WHERE id = ?`, row.ownerId);
    const store = db.get<Store>(`SELECT ${STORE_COLS} FROM stores WHERE owner_id = ?`, row.ownerId);
    if (!owner || !store) throw new HttpError(401, "Entre na sua conta para continuar.");
    return { owner, store };
  }

  function startSession(c: Context, ownerId: string): void {
    const plain = token("ses");
    db.run("INSERT INTO sessions (id, owner_id, token_hash, expires_at) VALUES (?, ?, ?, ?)",
      id("ssn"), ownerId, sha256(plain), new Date(Date.now() + 30 * 24 * 3600_000).toISOString());
    const https = process.env.COOKIE_SECURE === "true" || (process.env.APP_URL ?? "").startsWith("https://");
    const secure = https ? "; Secure" : "";
    c.header("Set-Cookie", `selpa_session=${plain}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${30 * 24 * 3600}${secure}`);
  }

  function limitAuth(c: Context): void {
    const ip = c.req.header("x-forwarded-for") ?? "local";
    if (!authLimit.check(ip)) throw new HttpError(429, "Muitas tentativas. Espere alguns minutos e tente de novo.");
  }

  app.get("/api/health", (c) => c.json({ ok: true, service: "selpa" }));
  app.get("/api/mcp-catalog", (c) => c.json(MCP_CATALOG));

  app.post("/api/auth/register", async (c) => {
    limitAuth(c);
    const body = z.object({
      name: z.string().min(2, "Informe o nome."), email: z.string().email("E-mail inválido."),
      password: z.string().min(8, "Sua senha precisa de pelo menos 8 caracteres."),
      storeName: z.string().min(2, "Informe o nome da loja."),
    }).parse(await c.req.json());
    const email = body.email.toLowerCase();
    if (db.get("SELECT id FROM owners WHERE email = ?", email)) throw new HttpError(409, "Já existe uma conta com este e-mail. Entre nela.");
    const owner: Owner = { id: id("own"), name: body.name.trim(), email, passwordHash: hashPassword(body.password), createdAt: nowIso() };
    let slug = slugify(body.storeName);
    if (db.get("SELECT id FROM stores WHERE slug = ?", slug)) slug = `${slug}-${owner.id.slice(4, 8)}`;
    const store: Store = { id: id("sto"), ownerId: owner.id, name: body.storeName.trim(), slug, description: "", logo: "", photo: "", currency: "BRL", createdAt: nowIso() };
    db.tx(() => {
      db.run("INSERT INTO owners (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)", owner.id, owner.name, owner.email, owner.passwordHash, owner.createdAt);
      db.run("INSERT INTO stores (id, owner_id, name, slug, description, logo, photo, currency, created_at) VALUES (?, ?, ?, ?, '', '', '', 'BRL', ?)", store.id, store.ownerId, store.name, store.slug, store.createdAt);
    });
    startSession(c, owner.id);
    return c.json({ owner: { id: owner.id, name: owner.name, email: owner.email }, store }, 201);
  });

  app.post("/api/auth/login", async (c) => {
    limitAuth(c);
    const body = z.object({ email: z.string().email("E-mail inválido."), password: z.string().min(1, "Informe a senha.") }).parse(await c.req.json());
    const owner = db.get<Owner>(`SELECT ${OWNER_COLS} FROM owners WHERE email = ?`, body.email.toLowerCase());
    if (!owner || !verifyPassword(body.password, owner.passwordHash)) throw new HttpError(401, "E-mail ou senha não conferem.");
    const store = db.get<Store>(`SELECT ${STORE_COLS} FROM stores WHERE owner_id = ?`, owner.id);
    startSession(c, owner.id);
    return c.json({ owner: { id: owner.id, name: owner.name, email: owner.email }, store });
  });

  app.post("/api/auth/logout", (c) => {
    const cookie = c.req.header("cookie") ?? "";
    const match = /(?:^|;\s*)selpa_session=([^;]+)/.exec(cookie);
    if (match?.[1]) db.run("DELETE FROM sessions WHERE token_hash = ?", sha256(match[1]));
    c.header("Set-Cookie", "selpa_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0");
    return c.json({ ok: true });
  });

  app.get("/api/me", (c) => {
    const { owner, store } = sessionOwner(c);
    return c.json({ owner: { id: owner.id, name: owner.name, email: owner.email }, store });
  });

  app.post("/api/auth/forgot", async (c) => {
    limitAuth(c);
    const body = z.object({ email: z.string().email("E-mail inválido.") }).parse(await c.req.json());
    const owner = db.get<Owner>(`SELECT ${OWNER_COLS} FROM owners WHERE email = ?`, body.email.toLowerCase());
    if (!owner) return c.json({ ok: true, message: translate(requestLocale(c.req.header("x-selpa-locale")), "Se este e-mail tiver conta, o link de recuperação será enviado.") });
    const plain = token("rst");
    db.run("INSERT INTO reset_tokens (id, owner_id, token_hash, expires_at, used_at) VALUES (?, ?, ?, ?, NULL)",
      id("rst"), owner.id, sha256(plain), new Date(Date.now() + 3600_000).toISOString());
    const base = process.env.APP_URL ?? "http://localhost:4173";
    const mail = resetMail(requestLocale(c.req.header("x-selpa-locale")), owner.name, `${base}/?reset=${plain}`);
    await deps.mailer.send(owner.email, mail.subject, mail.text);
    return c.json({ ok: true, message: translate(requestLocale(c.req.header("x-selpa-locale")), "Se este e-mail tiver conta, o link de recuperação será enviado.") });
  });

  app.post("/api/auth/reset", async (c) => {
    limitAuth(c);
    const body = z.object({ token: z.string().min(8), password: z.string().min(8, "Sua senha precisa de pelo menos 8 caracteres.") }).parse(await c.req.json());
    const row = db.get<{ id: string; ownerId: string; expiresAt: string; usedAt: string | null }>(
      "SELECT id, owner_id AS ownerId, expires_at AS expiresAt, used_at AS usedAt FROM reset_tokens WHERE token_hash = ?", sha256(body.token));
    if (!row || row.usedAt || row.expiresAt < nowIso()) throw new HttpError(400, "Este link de recuperação não vale mais. Solicite outro.");
    db.tx(() => {
      db.run("UPDATE owners SET password_hash = ? WHERE id = ?", hashPassword(body.password), row.ownerId);
      db.run("UPDATE reset_tokens SET used_at = ? WHERE id = ?", nowIso(), row.id);
      db.run("DELETE FROM sessions WHERE owner_id = ?", row.ownerId);
    });
    return c.json({ ok: true });
  });

  app.put("/api/store", async (c) => {
    const { store } = sessionOwner(c);
    const body = z.object({
      name: z.string().min(2, "Informe o nome da loja."), description: z.string().max(500, "Descrição longa demais."),
      logo: photoField, photo: photoField, currency: z.enum(["BRL", "USD", "EUR"]),
    }).parse(await c.req.json());
    db.run("UPDATE stores SET name = ?, description = ?, logo = ?, photo = ?, currency = ? WHERE id = ?",
      body.name.trim(), body.description.trim(), body.logo, body.photo, body.currency, store.id);
    return c.json({ store: db.get<Store>(`SELECT ${STORE_COLS} FROM stores WHERE id = ?`, store.id) });
  });

  // Cópia dos dados da loja para o dono: sem senha, sessões nem chaves MCP.
  app.get("/api/export", (c) => {
    const { store } = sessionOwner(c);
    c.header("Content-Disposition", `attachment; filename="selpa-${store.slug}.json"`);
    return c.json({
      exportedAt: nowIso(),
      store,
      categories: db.all("SELECT id, name FROM categories WHERE store_id = ? ORDER BY name", store.id),
      products: db.all(`SELECT ${PRODUCT_COLS} FROM products WHERE store_id = ? ORDER BY name`, store.id),
      orders: db.all<Parameters<typeof orderView>[1]>(
        "SELECT id, store_id AS storeId, code, customer_name AS customerName, customer_contact AS customerContact, status, source, total_cents AS totalCents, paid_cents AS paidCents, idempotency_key AS idempotencyKey, created_at AS createdAt FROM orders WHERE store_id = ? ORDER BY created_at", store.id,
      ).map((o) => orderView(db, o, store.currency)),
      payments: db.all("SELECT id, order_id AS orderId, provider, amount_cents AS amountCents, installments, status, created_at AS createdAt FROM payments WHERE store_id = ? ORDER BY created_at", store.id),
    });
  });

  app.get("/api/categories", (c) => {
    const { store } = sessionOwner(c);
    return c.json({ categories: db.all("SELECT id, name FROM categories WHERE store_id = ? ORDER BY name", store.id) });
  });
  app.post("/api/categories", async (c) => {
    const { store } = sessionOwner(c);
    const body = z.object({ name: z.string().min(1, "Informe o nome da categoria.") }).parse(await c.req.json());
    const category = { id: id("cat"), storeId: store.id, name: body.name.trim() };
    db.run("INSERT INTO categories (id, store_id, name) VALUES (?, ?, ?)", category.id, category.storeId, category.name);
    return c.json({ category }, 201);
  });
  app.delete("/api/categories/:id", (c) => {
    const { store } = sessionOwner(c);
    db.run("UPDATE products SET category_id = NULL WHERE store_id = ? AND category_id = ?", store.id, c.req.param("id"));
    db.run("DELETE FROM categories WHERE store_id = ? AND id = ?", store.id, c.req.param("id"));
    return c.json({ ok: true });
  });

  app.get("/api/products", (c) => {
    const { store } = sessionOwner(c);
    const rows = db.all<Parameters<typeof productView>[1]>(
      `SELECT ${PRODUCT_COLS} FROM products WHERE store_id = ? ORDER BY name`, store.id);
    return c.json({ products: rows.map((p) => productView(db, p, store.currency)) });
  });

  const productBody = z.object({
    sku: z.string().min(1, "Informe o SKU.").max(40, "SKU longo demais."), name: z.string().min(1, "Informe o nome do produto."),
    description: z.string().max(600).default(""), priceCents: z.number().int().min(0),
    stock: z.number().int().min(0).max(1_000_000), categoryId: z.string().nullable().default(null),
    photo: photoField.default(""), active: z.boolean().default(true),
  });

  function assertCategory(storeId: string, categoryId: string | null): void {
    if (categoryId && !db.get("SELECT id FROM categories WHERE id = ? AND store_id = ?", categoryId, storeId)) {
      throw new HttpError(404, "Categoria não encontrada.");
    }
  }

  app.post("/api/products", async (c) => {
    const { store } = sessionOwner(c);
    const body = productBody.parse(await c.req.json());
    assertCategory(store.id, body.categoryId);
    if (findProduct(db, store.id, body.sku)) throw new HttpError(409, "Já existe produto com este SKU no catálogo.");
    const pid = id("prd");
    db.run("INSERT INTO products (id, store_id, category_id, sku, name, description, price_cents, stock, photo, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      pid, store.id, body.categoryId, body.sku.trim(), body.name.trim(), body.description.trim(),
      body.priceCents, body.stock, body.photo, body.active ? 1 : 0, nowIso());
    const product = findProduct(db, store.id, pid);
    return c.json({ product: product ? productView(db, product, store.currency) : null }, 201);
  });

  app.put("/api/products/:id", async (c) => {
    const { store } = sessionOwner(c);
    const body = productBody.parse(await c.req.json());
    const existing = findProduct(db, store.id, c.req.param("id"));
    if (!existing) throw new HttpError(404, "Produto não encontrado.");
    assertCategory(store.id, body.categoryId);
    const clash = findProduct(db, store.id, body.sku);
    if (clash && clash.id !== existing.id) throw new HttpError(409, "Já existe produto com este SKU no catálogo.");
    db.run("UPDATE products SET category_id = ?, sku = ?, name = ?, description = ?, price_cents = ?, stock = ?, photo = ?, active = ? WHERE id = ?",
      body.categoryId, body.sku.trim(), body.name.trim(), body.description.trim(),
      body.priceCents, body.stock, body.photo, body.active ? 1 : 0, existing.id);
    const product = findProduct(db, store.id, existing.id);
    return c.json({ product: product ? productView(db, product, store.currency) : null });
  });

  app.delete("/api/products/:id", (c) => {
    const { store } = sessionOwner(c);
    db.run("UPDATE products SET active = 0 WHERE store_id = ? AND id = ?", store.id, c.req.param("id"));
    return c.json({ ok: true });
  });

  app.get("/api/orders", (c) => {
    const { store } = sessionOwner(c);
    return c.json({ orders: listOrders(db, store.id).map((o) => orderView(db, o)) });
  });

  app.post("/api/orders", async (c) => {
    const { store } = sessionOwner(c);
    const body = z.object({
      customerName: z.string().min(1, "Informe o nome de quem vai receber o pedido."), customerContact: z.string().default(""),
      items: z.array(z.object({ productId: z.string().min(1), qty: z.number().int().min(1) })).min(1, "O pedido precisa de pelo menos um item."),
    }).parse(await c.req.json());
    const prepared = prepareOrder(db, store.id, body.customerName, body.customerContact, body.items);
    const order = createOrder(db, store, prepared, "painel", null);
    return c.json({ order: orderView(db, order) }, 201);
  });

  app.patch("/api/orders/:id/status", async (c) => {
    const { store } = sessionOwner(c);
    const body = z.object({ status: z.string() }).parse(await c.req.json());
    const order = setOrderStatus(db, store.id, c.req.param("id"), body.status);
    return c.json({ order: orderView(db, order) });
  });

  app.post("/api/orders/:id/payments", async (c) => {
    const { store } = sessionOwner(c);
    const body = z.object({
      provider: z.enum(["pix", "stripe", "mercadopago"]),
      amountCents: z.number().int().min(1), installments: z.number().int().min(1).max(12).default(1),
    }).parse(await c.req.json());
    const order = getOrder(db, store.id, c.req.param("id"));
    if (!order) throw new HttpError(404, "Pedido não encontrado.");
    const payment = await createPayment(db, store, order, body.provider, body.amountCents, body.installments, deps.paymentEnv, deps.fetchFn);
    return c.json({ payment }, 201);
  });

  app.get("/api/orders/:id/receipt", (c) => {
    const { store } = sessionOwner(c);
    const order = getOrder(db, store.id, c.req.param("id"));
    if (!order) throw new HttpError(404, "Pedido não encontrado.");
    const receipt = buildReceipt(db, store, order, normalizeLocale(c.req.query("locale")));
    return c.json({ receipt });
  });

  app.post("/api/orders/:id/receipt/email", async (c) => {
    const { store } = sessionOwner(c);
    const order = getOrder(db, store.id, c.req.param("id"));
    if (!order) throw new HttpError(404, "Pedido não encontrado.");
    const body = z.object({
      locale: z.string().optional(),
      to: z.string().email("E-mail de destino inválido.").optional(),
    }).parse(await c.req.json().catch(() => ({})));
    const result = await sendReceiptMail(db, deps.mailer, store, order, normalizeLocale(body.locale), body.to);
    if (!result.sent) throw new HttpError(result.to ? 503 : 400, result.error ?? "Não foi possível enviar o recibo.");
    return c.json({ ok: true, to: result.to });
  });

  app.get("/api/payments", (c) => {
    const { store } = sessionOwner(c);
    return c.json({
      payments: db.all(
        "SELECT id, order_id AS orderId, provider, amount_cents AS amountCents, installments, status, checkout_url AS checkoutUrl, pix_code AS pixCode, created_at AS createdAt FROM payments WHERE store_id = ? ORDER BY created_at DESC LIMIT 100",
        store.id),
    });
  });

  // Pix estático não tem webhook: o recebimento é conferido no extrato e confirmado aqui.
  app.post("/api/payments/:id/confirm", async (c) => {
    const { store } = sessionOwner(c);
    confirmPix(db, store.id, c.req.param("id"));
    const mail = await sendPaidReceiptMail(db, deps.mailer, c.req.param("id"), requestLocale(c.req.header("x-selpa-locale")));
    return c.json({ ok: true, receiptSent: mail.sent });
  });

  app.post("/api/payments/:id/cancel", (c) => {
    const { store } = sessionOwner(c);
    cancelPayment(db, store.id, c.req.param("id"));
    return c.json({ ok: true });
  });

  app.get("/api/mcp-keys", (c) => {
    const { store } = sessionOwner(c);
    return c.json({
      keys: db.all(
        "SELECT id, name, scopes, revoked_at AS revokedAt, last_used_at AS lastUsedAt, created_at AS createdAt FROM mcp_keys WHERE store_id = ? ORDER BY created_at DESC",
        store.id),
    });
  });

  app.post("/api/mcp-keys", async (c) => {
    const { store } = sessionOwner(c);
    const body = z.object({
      name: z.string().min(1, "Informe um nome para a chave."),
      scopes: z.array(z.enum(SCOPES)).min(1, "Escolha pelo menos um escopo."),
    }).parse(await c.req.json());
    const plain = token("selpa_mcp");
    const keyId = id("key");
    db.run("INSERT INTO mcp_keys (id, store_id, name, token_hash, scopes, revoked_at, last_used_at, created_at) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?)",
      keyId, store.id, body.name.trim(), sha256(plain), [...new Set(body.scopes)].join(","), nowIso());
    return c.json({ key: { id: keyId, name: body.name.trim(), scopes: body.scopes }, token: plain }, 201);
  });

  app.delete("/api/mcp-keys/:id", (c) => {
    const { store } = sessionOwner(c);
    db.run("UPDATE mcp_keys SET revoked_at = ? WHERE store_id = ? AND id = ? AND revoked_at IS NULL", nowIso(), store.id, c.req.param("id"));
    return c.json({ ok: true });
  });

  app.get("/api/mcp-audit", (c) => {
    const { store } = sessionOwner(c);
    const locale = requestLocale(c.req.header("x-selpa-locale"));
    return c.json({
      audit: db.all<{ detail: string }>(
        "SELECT a.id, a.tool, a.ok, a.detail, a.duration_ms AS durationMs, a.created_at AS createdAt, k.name AS keyName FROM mcp_audit a LEFT JOIN mcp_keys k ON k.id = a.key_id WHERE a.store_id = ? ORDER BY a.created_at DESC LIMIT 100",
        store.id).map((row) => ({ ...row, detail: row.detail.split(" — ").map((part) => translate(locale, part)).join(" — ") })),
    });
  });

  app.get("/api/integrations", (c) => {
    sessionOwner(c);
    return c.json({
      integrations: {
        smtp: Boolean(process.env.SMTP_HOST),
        pix: Boolean(deps.paymentEnv.pixKey),
        stripe: Boolean(deps.paymentEnv.stripeSecretKey),
        mercadoPago: Boolean(deps.paymentEnv.mercadoPagoToken),
        mcp: true,
      },
    });
  });

  app.get("/api/summary", (c) => {
    const { store } = sessionOwner(c);
    const products = searchProducts(db, store.id);
    const orders = listOrders(db, store.id);
    return c.json({
      products: products.length,
      lowStock: products.filter((p) => p.stock <= 3).length,
      openOrders: orders.filter((o) => !["entregue", "cancelado"].includes(o.status)).length,
      revenueCents: orders.filter((o) => o.status !== "cancelado").reduce((sum, o) => sum + o.paidCents, 0),
      mcpCalls: db.get<{ n: number }>("SELECT COUNT(*) AS n FROM mcp_audit WHERE store_id = ?", store.id)?.n ?? 0,
    });
  });

  app.post("/api/webhooks/stripe", async (c) => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new HttpError(503, "Webhook da Stripe sem segredo configurado.");
    const payload = await c.req.text();
    if (!verifyStripeSignature(payload, c.req.header("stripe-signature") ?? "", secret)) throw new HttpError(400, "Assinatura inválida.");
    const event = JSON.parse(payload) as { id?: string; type?: string; data?: { object?: { metadata?: { payment_id?: string } } } };
    if (!event.id || !recordWebhook(db, "stripe", event.id)) return c.json({ ok: true, duplicate: true });
    if (event.type === "checkout.session.completed" && event.data?.object?.metadata?.payment_id) {
      const paymentId = event.data.object.metadata.payment_id;
      if (markPaymentPaid(db, paymentId)) await sendPaidReceiptMail(db, deps.mailer, paymentId);
    }
    return c.json({ ok: true });
  });

  app.post("/api/webhooks/mercadopago", async (c) => {
    const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
    if (!secret) throw new HttpError(503, "Webhook do Mercado Pago sem segredo configurado.");
    const body = (await c.req.json().catch(() => ({}))) as { id?: number | string; data?: { id?: string } };
    const dataId = c.req.query("data.id") ?? body.data?.id ?? "";
    const requestId = c.req.header("x-request-id") ?? "";
    if (!verifyMpSignature(c.req.header("x-signature") ?? "", secret, dataId, requestId)) throw new HttpError(400, "Assinatura inválida.");
    const eventId = String(body.id ?? dataId);
    if (!recordWebhook(db, "mercadopago", eventId)) return c.json({ ok: true, duplicate: true });
    const mpToken = deps.paymentEnv.mercadoPagoToken;
    if (mpToken && dataId) {
      const res = await deps.fetchFn(`https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`, {
        headers: { Authorization: `Bearer ${mpToken}` },
      });
      if (res.ok) {
        const payment = (await res.json()) as { status?: string; external_reference?: string };
        if (payment.status === "approved" && payment.external_reference) {
          if (markPaymentPaid(db, payment.external_reference)) {
            await sendPaidReceiptMail(db, deps.mailer, payment.external_reference);
          }
        }
      }
    }
    return c.json({ ok: true });
  });

  // Transporte MCP por HTTP (Streamable HTTP, sem sessão): registrado no servidor HTTP abaixo.
  app.all("/mcp", (c) => c.json({ error: "Use o transporte MCP nesta rota com a sua chave." }, 405));

  if (deps.staticDir) {
    const mime: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
    app.get("*", (c) => {
      const path = normalize(c.req.path).replace(/^(\.\.[/\\])+/, "");
      const file = join(deps.staticDir ?? "", path === "/" ? "index.html" : path);
      const target = existsSync(file) && statSync(file).isFile() ? file : join(deps.staticDir ?? "", "index.html");
      if (!existsSync(target)) return c.text("Selpa: rode npm run build para gerar a interface.", 503);
      return new Response(readFileSync(target), { headers: { "Content-Type": mime[extname(target)] ?? "application/octet-stream" } });
    });
  }

  // Exposto para o servidor HTTP aplicar o limite do MCP.
  (app as unknown as { mcpLimit: RateLimiter }).mcpLimit = mcpLimit;
  return app;
}

async function handleMcp(deps: AppDeps, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const sendJson = (status: number, body: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const auth = req.headers.authorization ?? "";
  const plain = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  const found = authenticateKey(deps.db, plain);
  if (!found) {
    sendJson(401, { jsonrpc: "2.0", error: { code: -32001, message: "Chave MCP inválida ou revogada. Gere uma chave no painel da Selpa." }, id: null });
    return;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  let body: unknown;
  const raw = Buffer.concat(chunks).toString("utf8");
  if (raw) { try { body = JSON.parse(raw); } catch { sendJson(400, { error: "JSON inválido." }); return; } }
  const server = createMcpServer(deps.db, found.store, found.key);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => { void transport.close(); void server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, body);
}

export function createHttpServer(deps: AppDeps): Server {
  const app = createApp(deps);
  const listener = getRequestListener(app.fetch);
  const mcpLimit = (app as unknown as { mcpLimit: RateLimiter }).mcpLimit;
  return createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/mcp") {
      const ip = req.socket.remoteAddress ?? "local";
      if (!mcpLimit.check(ip)) {
        res.writeHead(429, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Muitas chamadas MCP. Espere um minuto." }));
        return;
      }
      handleMcp(deps, req, res).catch(() => {
        if (!res.headersSent) { res.writeHead(500, { "Content-Type": "application/json" }); res.end(JSON.stringify({ error: "Falha no servidor MCP." })); }
      });
      return;
    }
    void listener(req, res);
  });
}

