import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { chromium } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { seedDemo } from "./seed-demo.mjs";

const PORT = 4187;
const BASE = `http://127.0.0.1:${PORT}`;
rmSync("/tmp/selpa-shots.db", { force: true });
rmSync("/tmp/selpa-shots.db-wal", { force: true });
rmSync("/tmp/selpa-shots.db-shm", { force: true });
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
  // Uma chamada MCP real para a auditoria aparecer na captura das ferramentas.
  const client = new Client({ name: "capturas-selpa", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${seeded.mcpToken}` } },
  }));
  const prepared = await client.callTool({
    name: "prepare_order",
    arguments: { customer_name: "Rui Almeida", items: [{ product: "MEL-300", qty: 1 }, { product: "CAF-500", qty: 1 }] },
  });
  const tokenMatch = /cfm_[\w-]+/.exec(JSON.stringify(prepared.content));
  await client.callTool({
    name: "confirm_order",
    arguments: { confirmation_token: tokenMatch?.[0], idempotency_key: "capturas-rui-1" },
  });
  await client.close();

  const browser = await chromium.launch();
  const [name, value] = seeded.cookie.split("=");
  for (const width of [1440, 1366, 768, 390]) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 } });
    await page.goto(BASE);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `capturas/landing-${width}.png` });
    await page.evaluate(() => localStorage.setItem("selpa-session", "1"));
    await page.context().addCookies([{ name, value, url: BASE }]);
    await page.goto(BASE);
    await page.getByRole("heading", { name: "Minha prateleira" }).waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `capturas/prateleira-${width}.png` });
    if (width === 1440 || width === 390) {
      await page.getByRole("button", { name: /Pedidos/ }).click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `capturas/pedidos-${width}.png` });
      await page.getByRole("button", { name: /Ferramentas/ }).click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `capturas/ferramentas-${width}.png` });
    }
    await page.close();
  }
  await browser.close();
  copyFileSync("capturas/landing-1440.png", "docs/assets/landing-1440.png");
  copyFileSync("capturas/prateleira-1440.png", "docs/assets/prateleira-1440.png");
  copyFileSync("capturas/ferramentas-1440.png", "docs/assets/ferramentas-1440.png");
  process.stdout.write("Capturas gravadas em capturas/ e docs/assets/.\n");
} finally {
  server.kill();
}
