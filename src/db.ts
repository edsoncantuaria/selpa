import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export interface Owner { id: string; name: string; email: string; passwordHash: string; createdAt: string }
export interface Store { id: string; ownerId: string; name: string; slug: string; description: string; logo: string; photo: string; currency: string; createdAt: string }
export interface Category { id: string; storeId: string; name: string }
export interface Product { id: string; storeId: string; categoryId: string | null; sku: string; name: string; description: string; priceCents: number; stock: number; photo: string; active: number; createdAt: string }
export interface Order { id: string; storeId: string; code: string; customerName: string; customerContact: string; status: string; source: string; totalCents: number; paidCents: number; idempotencyKey: string | null; createdAt: string }
export interface OrderItem { id: string; orderId: string; productId: string; name: string; sku: string; qty: number; unitCents: number }
export interface McpKey { id: string; storeId: string; name: string; tokenHash: string; scopes: string; revokedAt: string | null; lastUsedAt: string | null; createdAt: string }
export interface Payment { id: string; orderId: string; storeId: string; provider: string; amountCents: number; installments: number; status: string; checkoutUrl: string; pixCode: string; externalId: string; createdAt: string }

const SCHEMA = `
CREATE TABLE IF NOT EXISTS owners (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS reset_tokens (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL, used_at TEXT);
CREATE TABLE IF NOT EXISTS stores (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL UNIQUE, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, description TEXT NOT NULL DEFAULT '', logo TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '', currency TEXT NOT NULL DEFAULT 'BRL', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, store_id TEXT NOT NULL, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, store_id TEXT NOT NULL, category_id TEXT, sku TEXT NOT NULL, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', price_cents INTEGER NOT NULL, stock INTEGER NOT NULL DEFAULT 0, photo TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, UNIQUE(store_id, sku));
CREATE TABLE IF NOT EXISTS orders (id TEXT PRIMARY KEY, store_id TEXT NOT NULL, code TEXT NOT NULL, customer_name TEXT NOT NULL, customer_contact TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'novo', source TEXT NOT NULL DEFAULT 'painel', total_cents INTEGER NOT NULL, paid_cents INTEGER NOT NULL DEFAULT 0, idempotency_key TEXT, created_at TEXT NOT NULL, UNIQUE(store_id, idempotency_key));
CREATE TABLE IF NOT EXISTS order_items (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, product_id TEXT NOT NULL, name TEXT NOT NULL, sku TEXT NOT NULL, qty INTEGER NOT NULL, unit_cents INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mcp_keys (id TEXT PRIMARY KEY, store_id TEXT NOT NULL, name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, scopes TEXT NOT NULL, revoked_at TEXT, last_used_at TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS mcp_audit (id TEXT PRIMARY KEY, store_id TEXT NOT NULL, key_id TEXT, tool TEXT NOT NULL, ok INTEGER NOT NULL, detail TEXT NOT NULL DEFAULT '', duration_ms INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS confirmations (id TEXT PRIMARY KEY, store_id TEXT NOT NULL, key_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, payload TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT);
CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, order_id TEXT NOT NULL, store_id TEXT NOT NULL, provider TEXT NOT NULL, amount_cents INTEGER NOT NULL, installments INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'pendente', checkout_url TEXT NOT NULL DEFAULT '', pix_code TEXT NOT NULL DEFAULT '', external_id TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS webhook_events (id TEXT PRIMARY KEY, provider TEXT NOT NULL, event_id TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(provider, event_id));
`;

export class Db {
  readonly raw: DatabaseSync;
  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.raw = new DatabaseSync(path);
    this.raw.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.raw.exec(SCHEMA);
  }
  run(sql: string, ...params: (string | number | null)[]): void {
    this.raw.prepare(sql).run(...params);
  }
  get<T>(sql: string, ...params: (string | number | null)[]): T | undefined {
    return this.raw.prepare(sql).get(...params) as T | undefined;
  }
  all<T>(sql: string, ...params: (string | number | null)[]): T[] {
    return this.raw.prepare(sql).all(...params) as T[];
  }
  tx<T>(fn: () => T): T {
    this.raw.exec("BEGIN");
    try { const out = fn(); this.raw.exec("COMMIT"); return out; }
    catch (err) { this.raw.exec("ROLLBACK"); throw err; }
  }
  close(): void {
    this.raw.close();
  }
}
