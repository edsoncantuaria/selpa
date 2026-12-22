import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { chromium } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { seedDemo } from "./seed-demo.mjs";

const PORT = 4187;
const BASE = `http://127.0.0.1:${PORT}`;
for (const suffix of ["", "-wal", "-shm"]) rmSync(`/tmp/selpa-shots.db${suffix}`, { force: true });
rmSync("capturas", { recursive: true, force: true });
mkdirSync("capturas", { recursive: true });
mkdirSync("docs/assets", { recursive: true });

const server = spawn("node", ["dist/main.js"], {
  env: { ...process.env, PORT: String(PORT), SELPA_DB: "/tmp/selpa-shots.db", PIX_KEY: "loja@exemplo.com.br" },
  stdio: "ignore",
});
try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch { /* subindo */ }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const seeded = await seedDemo(BASE);
  const client = new Client({ name: "capturas-selpa", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${seeded.mcpToken}` } },
  }));
  const prepared = await client.callTool({
    name: "prepare_order",
    arguments: { customer_name: "Rui Almeida", items: [{ product: "MEL-300", qty: 1 }, { product: "CAF-500", qty: 1 }] },
  });
  const tokenMatch = /cfm_[\w-]+/.exec(JSON.stringify(prepared.content));
  await client.callTool({ name: "confirm_order", arguments: { confirmation_token: tokenMatch?.[0], idempotency_key: "capturas-rui-1" } });
  await client.close();

  const browser = await chromium.launch();
  const [name, value] = seeded.cookie.split("=");
  const area = (page, label) => page.getByRole("navigation", { name: "Selpa" }).locator("button:visible", { hasText: label });
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: width === 390 ? 844 : 900 }, reducedMotion: "reduce" });
    await context.addInitScript(() => localStorage.setItem("selpa-locale", "pt"));
    const page = await context.newPage();
    const shot = async (file, options = {}) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `capturas/${file}-${width}.png`, ...options });
    };
    await page.goto(BASE);
    await shot("landing-inicial");
    if (width === 390) await page.screenshot({ path: "capturas/landing-390.png" });
    await page.getByRole("button", { name: /Preparar pedido/ }).click();
    await page.getByRole("button", { name: /Confirmar pedido/ }).click();
    await shot("landing-completa", { fullPage: true });
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await shot("login");
    await context.addCookies([{ name, value, url: BASE }]);
    await page.evaluate(() => localStorage.setItem("selpa-session", "1"));
    await page.goto(BASE);
    await page.getByRole("heading", { name: "Catálogo" }).waitFor();
    await shot("sistema");
    await page.locator(".res-open").first().click();
    await shot("produto");
    await page.keyboard.press("Escape");
    await area(page, "Pedidos").click();
    await shot("pedidos");
    await page.locator("tbody tr").first().click();
    await shot("pedido-detalhe");
    await page.keyboard.press("Escape");
    await area(page, "Assistentes").click();
    await shot("assistentes");
    await area(page, "Ajustes").click();
    await shot("ajustes");
    await context.close();
  }
  const og = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" });
  await og.goto(BASE);
  await og.evaluate(() => { localStorage.removeItem("selpa-session"); });
  await og.context().clearCookies();
  await og.goto(BASE);
  await og.evaluate(() => document.fonts.ready);
  await og.screenshot({ path: "web/public/og.png" });
  await browser.close();
  for (const file of ["landing-inicial-1440", "sistema-1440", "pedidos-1440", "assistentes-1440", "sistema-390"]) {
    copyFileSync(`capturas/${file}.png`, `docs/assets/${file}.png`);
  }
  process.stdout.write("Capturas gravadas em capturas/, docs/assets/ e web/public/og.png.\n");
} finally {
  server.kill();
}
