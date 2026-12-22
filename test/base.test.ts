import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Db } from "../src/db.js";
import { pixCode, verifyMpSignature, verifyStripeSignature } from "../src/util.js";

describe("banco", () => {
  it("os dados persistem depois de fechar e reabrir o banco", async () => {
    const dir = mkdtempSync(join(tmpdir(), "selpa-persist-"));
    const file = join(dir, "selpa.db");
    try {
      const first = new Db(file);
      const now = new Date().toISOString();
      first.run("INSERT INTO owners (id, name, email, password_hash, created_at) VALUES ('own_p', 'Pia', 'pia@exemplo.com', 'x', ?)", now);
      first.run("INSERT INTO stores (id, owner_id, name, slug, description, logo, photo, currency, created_at) VALUES ('sto_p', 'own_p', 'Loja Persistente', 'loja-persistente', '', '', '', 'BRL', ?)", now);
      first.run("INSERT INTO orders (id, store_id, code, customer_name, customer_contact, status, source, total_cents, paid_cents, idempotency_key, created_at) VALUES ('ord_p', 'sto_p', '#1001', 'Pia', '', 'novo', 'painel', 1000, 0, NULL, ?)", now);
      first.close();
      const second = new Db(file);
      const row = second.get<{ code: string }>("SELECT code FROM orders WHERE id = 'ord_p'");
      expect(row?.code).toBe("#1001");
      second.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("utilitários", () => {
  it("pixCode e assinaturas conferem", () => {
    const code = pixCode("chave@exemplo.com", "Loja da Lia", "São Paulo", 12345, "pay_abc");
    expect(code).toContain("123.45");
    expect(code.slice(-4)).toMatch(/^[0-9A-F]{4}$/);
    const ts = Math.floor(Date.now() / 1000);
    const sig = createHmac("sha256", "segredo").update(`${ts}.{"a":1}`).digest("hex");
    expect(verifyStripeSignature('{"a":1}', `t=${ts},v1=${sig}`, "segredo")).toBe(true);
    expect(verifyStripeSignature('{"a":2}', `t=${ts},v1=${sig}`, "segredo")).toBe(false);
    const mpSig = createHmac("sha256", "segredo").update("id:1;request-id:r;ts:9;").digest("hex");
    expect(verifyMpSignature(`ts=9,v1=${mpSig}`, "segredo", "1", "r")).toBe(true);
  });
});
