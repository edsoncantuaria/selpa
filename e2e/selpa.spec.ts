import { expect, test } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { seedDemo } from "../scripts/seed-demo.mjs";

const BASE = "http://127.0.0.1:4179";

test("landing sem overflow e sem erro de console em 1440 e 390", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  page.on("pageerror", (err) => errors.push(String(err)));
  for (const width of [1440, 1366, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /coloco a minha loja/i })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test("fluxo completo: prateleira, chave MCP, pedido pelo assistente e cobrança Pix", async ({ page }) => {
  const seeded = await seedDemo(BASE) as { cookie: string; mcpToken: string };
  const [name, value] = seeded.cookie.split("=");
  await page.addInitScript(() => localStorage.setItem("selpa-session", "1"));
  await page.context().addCookies([{ name: name ?? "", value: value ?? "", url: BASE }]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Minha prateleira" })).toBeVisible();
  await expect(page.getByText("Café em grãos 500 g")).toBeVisible();

  // Cliente MCP real por HTTP: prepara, confirma e o pedido aparece no painel.
  const client = new Client({ name: "e2e-selpa", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${seeded.mcpToken}` } },
  }));
  const prepared = await client.callTool({
    name: "prepare_order",
    arguments: { customer_name: "Rui Almeida", items: [{ product: "MEL-300", qty: 1 }] },
  });
  const tokenMatch = /cfm_[\w-]+/.exec(JSON.stringify(prepared.content));
  expect(tokenMatch?.[0]).toBeTruthy();
  const confirmed = await client.callTool({
    name: "confirm_order",
    arguments: { confirmation_token: tokenMatch?.[0], idempotency_key: "e2e-rui-1" },
  });
  expect(JSON.stringify(confirmed.content)).toContain("criado");
  await client.close();

  // Cliente MCP real por stdio contra o mesmo banco.
  const stdioClient = new Client({ name: "e2e-stdio", version: "1.0.0" });
  await stdioClient.connect(new StdioClientTransport({
    command: "node",
    args: ["dist/mcp-stdio.js"],
    env: { ...process.env, SELPA_DB: "/tmp/selpa-e2e.db", SELPA_MCP_TOKEN: seeded.mcpToken },
  }));
  const found = await stdioClient.callTool({ name: "search_products", arguments: { query: "mel" } });
  expect(JSON.stringify(found.content)).toContain("MEL-300");
  await stdioClient.close();

  await page.getByRole("button", { name: /Pedidos/ }).click();
  await expect(page.getByText("Rui Almeida")).toBeVisible();
  await expect(page.getByText("assistente (MCP)")).toBeVisible();

  // Cobrança Pix parcial pelo painel.
  await page.getByRole("button", { name: "Cobrar" }).first().click();
  await page.getByLabel(/Valor/).fill("10,00");
  await page.getByRole("button", { name: "Gerar a cobrança" }).click();
  await expect(page.getByText(/br\.gov\.bcb\.pix/)).toBeVisible();

  await page.getByRole("button", { name: "Cancelar" }).click();

  // Trilho de ferramentas com auditoria das chamadas.
  await page.getByRole("button", { name: /Ferramentas/ }).click();
  await expect(page.getByRole("heading", { name: "Meu trilho de ferramentas" })).toBeVisible();
  await expect(page.getByText("confirm_order").first()).toBeVisible();

  // Mobile: barra inferior e sem overflow.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /Prateleira/ }).click();
  await expect(page.getByRole("heading", { name: "Minha prateleira" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
