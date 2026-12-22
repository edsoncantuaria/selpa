import type { Db, McpKey, Order, OrderItem, Product, Store } from "./db.js";
import { HttpError, id, money, nowIso, sha256, token } from "./util.js";

export const SCOPES = ["catalog:read", "orders:read", "orders:write"] as const;
export type Scope = (typeof SCOPES)[number];

export interface OrderLine { productId: string; qty: number }
export interface PreparedOrder {
  customerName: string; customerContact: string;
  lines: { productId: string; sku: string; name: string; qty: number; unitCents: number }[];
  totalCents: number;
}

export function productView(db: Db, p: Product, currency = "BRL"): Record<string, unknown> {
  const cat = p.categoryId
    ? db.get<{ name: string }>("SELECT name FROM categories WHERE id = ?", p.categoryId)
    : undefined;
  return {
    id: p.id, sku: p.sku, name: p.name, description: p.description,
    priceCents: p.priceCents, price: money(p.priceCents, currency), stock: p.stock,
    inStock: p.stock > 0, category: cat?.name ?? null, categoryId: p.categoryId,
    photo: p.photo, active: p.active === 1,
  };
}

export function searchProducts(db: Db, storeId: string, query = "", category = "", inStockOnly = false): Product[] {
  const rows = db.all<Product>(
    "SELECT id, store_id AS storeId, category_id AS categoryId, sku, name, description, price_cents AS priceCents, stock, photo, active, created_at AS createdAt FROM products WHERE store_id = ? AND active = 1 ORDER BY name",
    storeId,
  );
  const q = query.trim().toLowerCase();
  return rows.filter((p) => {
    if (inStockOnly && p.stock <= 0) return false;
    if (q && !`${p.name} ${p.sku} ${p.description}`.toLowerCase().includes(q)) return false;
    if (category) {
      const cat = p.categoryId
        ? db.get<{ name: string }>("SELECT name FROM categories WHERE id = ?", p.categoryId)
        : undefined;
      if ((cat?.name ?? "").toLowerCase() !== category.trim().toLowerCase()) return false;
    }
    return true;
  });
}

export function findProduct(db: Db, storeId: string, ref: string): Product | undefined {
  return db.get<Product>(
    "SELECT id, store_id AS storeId, category_id AS categoryId, sku, name, description, price_cents AS priceCents, stock, photo, active, created_at AS createdAt FROM products WHERE store_id = ? AND (id = ? OR sku = ?)",
    storeId, ref, ref,
  );
}

export function prepareOrder(db: Db, storeId: string, customerName: string, customerContact: string, lines: OrderLine[]): PreparedOrder {
  if (!customerName.trim()) throw new HttpError(400, "Informe o nome de quem vai receber o pedido.");
  if (!lines.length) throw new HttpError(400, "O pedido precisa de pelo menos um item.");
  const merged = new Map<string, number>();
  for (const line of lines) {
    if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 999) throw new HttpError(400, "Quantidade inválida em um item do pedido.");
    merged.set(line.productId, (merged.get(line.productId) ?? 0) + line.qty);
  }
  const preparedLines: PreparedOrder["lines"] = [];
  let totalCents = 0;
  for (const [ref, qty] of merged) {
    const product = findProduct(db, storeId, ref);
    if (!product || product.active !== 1) throw new HttpError(404, `Produto ${ref} não encontrado no catálogo.`);
    if (product.stock < qty) throw new HttpError(409, `Estoque insuficiente de ${product.name}: restam ${product.stock}.`);
    preparedLines.push({ productId: product.id, sku: product.sku, name: product.name, qty, unitCents: product.priceCents });
    totalCents += qty * product.priceCents;
  }
  return { customerName: customerName.trim(), customerContact: customerContact.trim(), lines: preparedLines, totalCents };
}

export function findOrderByKey(db: Db, storeId: string, idempotencyKey: string): Order | undefined {
  return db.get<Order>(
    "SELECT id, store_id AS storeId, code, customer_name AS customerName, customer_contact AS customerContact, status, source, total_cents AS totalCents, paid_cents AS paidCents, idempotency_key AS idempotencyKey, created_at AS createdAt FROM orders WHERE store_id = ? AND idempotency_key = ?",
    storeId, idempotencyKey,
  );
}

export function createOrder(db: Db, store: Store, prepared: PreparedOrder, source: string, idempotencyKey: string | null): Order {
  if (idempotencyKey) {
    const existing = findOrderByKey(db, store.id, idempotencyKey);
    if (existing) return existing;
  }
  return db.tx(() => {
    // Revalida estoque dentro da transação: o preparo pode ter envelhecido.
    for (const line of prepared.lines) {
      const product = findProduct(db, store.id, line.productId);
      if (!product || product.stock < line.qty) throw new HttpError(409, `Estoque insuficiente de ${line.name}.`);
    }
    const count = db.get<{ n: number }>("SELECT COUNT(*) AS n FROM orders WHERE store_id = ?", store.id)?.n ?? 0;
    const order: Order = {
      id: id("ord"), storeId: store.id, code: `#${1001 + count}`,
      customerName: prepared.customerName, customerContact: prepared.customerContact,
      status: "novo", source, totalCents: prepared.totalCents, paidCents: 0,
      idempotencyKey, createdAt: nowIso(),
    };
    db.run(
      "INSERT INTO orders (id, store_id, code, customer_name, customer_contact, status, source, total_cents, paid_cents, idempotency_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)",
      order.id, order.storeId, order.code, order.customerName, order.customerContact,
      order.status, order.source, order.totalCents, order.idempotencyKey, order.createdAt,
    );
    for (const line of prepared.lines) {
      db.run("INSERT INTO order_items (id, order_id, product_id, name, sku, qty, unit_cents) VALUES (?, ?, ?, ?, ?, ?, ?)",
        id("itm"), order.id, line.productId, line.name, line.sku, line.qty, line.unitCents);
      db.run("UPDATE products SET stock = stock - ? WHERE id = ?", line.qty, line.productId);
    }
    return order;
  });
}

export function orderView(db: Db, order: Order, currency = "BRL"): Record<string, unknown> {
  const items = db.all<OrderItem>(
    "SELECT id, order_id AS orderId, product_id AS productId, name, sku, qty, unit_cents AS unitCents FROM order_items WHERE order_id = ?",
    order.id,
  );
  return {
    id: order.id, code: order.code, customerName: order.customerName,
    customerContact: order.customerContact, status: order.status, source: order.source,
    totalCents: order.totalCents, total: money(order.totalCents, currency),
    paidCents: order.paidCents, balanceCents: order.totalCents - order.paidCents,
    createdAt: order.createdAt,
    items: items.map((i) => ({ ...i, subtotalCents: i.qty * i.unitCents })),
  };
}

export function getOrder(db: Db, storeId: string, ref: string): Order | undefined {
  return db.get<Order>(
    "SELECT id, store_id AS storeId, code, customer_name AS customerName, customer_contact AS customerContact, status, source, total_cents AS totalCents, paid_cents AS paidCents, idempotency_key AS idempotencyKey, created_at AS createdAt FROM orders WHERE store_id = ? AND (id = ? OR code = ?)",
    storeId, ref, ref.startsWith("#") ? ref : `#${ref}`,
  );
}

export function listOrders(db: Db, storeId: string, status = ""): Order[] {
  const rows = db.all<Order>(
    "SELECT id, store_id AS storeId, code, customer_name AS customerName, customer_contact AS customerContact, status, source, total_cents AS totalCents, paid_cents AS paidCents, idempotency_key AS idempotencyKey, created_at AS createdAt FROM orders WHERE store_id = ? ORDER BY created_at DESC LIMIT 200",
    storeId,
  );
  return status ? rows.filter((o) => o.status === status) : rows;
}

export function setOrderStatus(db: Db, storeId: string, orderId: string, status: string): Order {
  const allowed = ["novo", "confirmado", "separando", "entregue", "cancelado"];
  if (!allowed.includes(status)) throw new HttpError(400, "Estado de pedido inválido.");
  const order = getOrder(db, storeId, orderId);
  if (!order) throw new HttpError(404, "Pedido não encontrado.");
  db.tx(() => {
    const items = db.all<OrderItem>(
      "SELECT id, order_id AS orderId, product_id AS productId, name, sku, qty, unit_cents AS unitCents FROM order_items WHERE order_id = ?",
      order.id,
    );
    // Reabrir um cancelado reserva o estoque de novo, para não devolver duas vezes.
    if (order.status === "cancelado" && status !== "cancelado") {
      for (const item of items) {
        const product = findProduct(db, storeId, item.productId);
        if (!product || product.stock < item.qty) throw new HttpError(409, `Estoque insuficiente de ${item.name}.`);
        db.run("UPDATE products SET stock = stock - ? WHERE id = ?", item.qty, item.productId);
      }
    }
    if (status === "cancelado" && order.status !== "cancelado") {
      for (const item of items) db.run("UPDATE products SET stock = stock + ? WHERE id = ?", item.qty, item.productId);
      // Cancelar o pedido encerra cobranças ainda pendentes e preserva as já pagas.
      db.run("UPDATE payments SET status = 'cancelado' WHERE order_id = ? AND status = 'pendente'", order.id);
    }
    db.run("UPDATE orders SET status = ? WHERE id = ?", status, order.id);
  });
  return { ...order, status };
}

export function issueConfirmation(db: Db, storeId: string, keyId: string, prepared: PreparedOrder): string {
  const plain = token("cfm");
  db.run("INSERT INTO confirmations (id, store_id, key_id, token_hash, payload, expires_at, used_at) VALUES (?, ?, ?, ?, ?, ?, NULL)",
    id("cnf"), storeId, keyId, sha256(plain), JSON.stringify(prepared),
    new Date(Date.now() + 15 * 60_000).toISOString());
  return plain;
}

export function consumeConfirmation(db: Db, storeId: string, keyId: string, plain: string): PreparedOrder {
  const row = db.get<{ id: string; payload: string; expiresAt: string; usedAt: string | null }>(
    "SELECT id, payload, expires_at AS expiresAt, used_at AS usedAt FROM confirmations WHERE store_id = ? AND key_id = ? AND token_hash = ?",
    storeId, keyId, sha256(plain),
  );
  if (!row) throw new HttpError(400, "Confirmação inválida. Prepare o pedido de novo e peça confirmação.");
  if (row.usedAt) throw new HttpError(409, "Esta confirmação já foi usada.");
  if (row.expiresAt < nowIso()) throw new HttpError(410, "A confirmação expirou. Prepare o pedido de novo.");
  db.run("UPDATE confirmations SET used_at = ? WHERE id = ?", nowIso(), row.id);
  return JSON.parse(row.payload) as PreparedOrder;
}

export function authenticateKey(db: Db, plain: string): { key: McpKey; store: Store } | null {
  if (!plain) return null;
  const key = db.get<McpKey>(
    "SELECT id, store_id AS storeId, name, token_hash AS tokenHash, scopes, revoked_at AS revokedAt, last_used_at AS lastUsedAt, created_at AS createdAt FROM mcp_keys WHERE token_hash = ?",
    sha256(plain),
  );
  if (!key || key.revokedAt) return null;
  const store = db.get<Store>(
    "SELECT id, owner_id AS ownerId, name, slug, description, logo, photo, currency, created_at AS createdAt FROM stores WHERE id = ?",
    key.storeId,
  );
  if (!store) return null;
  db.run("UPDATE mcp_keys SET last_used_at = ? WHERE id = ?", nowIso(), key.id);
  return { key, store };
}

export function audit(db: Db, storeId: string, keyId: string | null, tool: string, ok: boolean, detail: string, durationMs: number): void {
  db.run("INSERT INTO mcp_audit (id, store_id, key_id, tool, ok, detail, duration_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    id("aud"), storeId, keyId, tool, ok ? 1 : 0, detail.slice(0, 300), durationMs, nowIso());
}

export function hasScope(key: McpKey, scope: Scope): boolean {
  return key.scopes.split(",").includes(scope);
}
