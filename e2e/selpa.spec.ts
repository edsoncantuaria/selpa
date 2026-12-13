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
    await expect(page.getByRole("heading", { name: /Loja na prateleira/i })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test("landing: demonstração do trilho MCP com confirmação e idempotência", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "search_products" }).click();
  await expect(page.locator(".etiqueta-produto.acesa")).toBeVisible();
  await page.getByRole("button", { name: "get_product" }).click();
  await expect(page.locator(".demo-leitura")).toContainText("Café em grãos 500 g");

  await page.getByRole("button", { name: "prepare_order" }).click();
  await expect(page.locator(".demo-pedido")).toBeVisible();
  await expect(page.locator(".demo-token")).toContainText("cfm-demo-");

  await page.getByRole("button", { name: "confirm_order" }).click();
  const confirmar = page.getByRole("button", { name: /Confirmar pedido/ });
  await expect(confirmar).toBeVisible();
  await confirmar.click();
  await expect(page.locator(".selo-assentado")).toBeVisible();
  await expect(page.locator(".demo-confirmado")).toContainText("PD-1042");

  // Repetir a confirmação não duplica: o mesmo pedido, um único selo.
  await page.getByRole("button", { name: "confirm_order" }).click();
  await expect(page.locator(".demo-nota")).toContainText("não duplica");
  await expect(page.getByText("PD-1042")).toHaveCount(1);
  await page.getByRole("button", { name: "get_order" }).click();
  await expect(page.locator(".demo-pedido")).toContainText("PD-1042");

  // Mobile 390: faixa do trilho e confirmação logo após a prateleira, sem overflow.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "prepare_order" }).click();
  await expect(page.getByRole("button", { name: /Confirmar pedido/ })).toBeVisible();
  await page.getByRole("button", { name: /Confirmar pedido/ }).click();
  await expect(page.locator(".selo-assentado")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("fluxo completo: prateleira, chave MCP, pedido pelo assistente e cobrança Pix", async ({ page }) => {
  const seeded = await seedDemo(BASE) as { cookie: string; mcpToken: string };
  const [name, value] = seeded.cookie.split("=");
  await page.addInitScript(() => localStorage.setItem("selpa-session", "1"));
  await page.context().addCookies([{ name: name ?? "", value: value ?? "", url: BASE }]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Prateleira" })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "Trilho de ferramentas" })).toBeVisible();
  await expect(page.getByText("confirm_order").first()).toBeVisible();

  // Mobile: barra inferior e sem overflow.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: /Prateleira/ }).click();
  await expect(page.getByRole("heading", { name: "Prateleira" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("clean UX: drawer de produto, menu secundário, KPI filtrável e acordeão MCP", async ({ page }) => {
  const loginRes = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "lia@lojadala.example", password: "demonstracao-1" }),
  });
  expect(loginRes.ok).toBe(true);
  const rawCookie = (loginRes.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  const [name, value] = rawCookie.split("=");
  await page.addInitScript(() => localStorage.setItem("selpa-session", "1"));
  await page.context().addCookies([{ name: name ?? "", value: value ?? "", url: BASE }]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Prateleira" })).toBeVisible();

  // Alerta KPI clicável de estoque baixo filtra a lista e exibe chip removível.
  const lowStockAlert = page.getByRole("button", { name: /com estoque baixo/i });
  await expect(lowStockAlert).toBeVisible();
  await lowStockAlert.click();
  await expect(lowStockAlert).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Caderno pautado A5")).toBeVisible();
  await expect(page.getByText("Café em grãos 500 g")).toHaveCount(0);
  await page.getByRole("button", { name: /Estoque baixo/ }).click();
  await expect(page.getByText("Café em grãos 500 g")).toBeVisible();

  // Clicar no produto abre o drawer de edição (não formulário permanente).
  await page.getByText("Café em grãos 500 g").click();
  const drawer = page.getByRole("dialog", { name: "Editar produto" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByLabel("SKU")).toHaveValue("CAF-500");
  await drawer.getByRole("button", { name: "Cancelar" }).click();
  await expect(drawer).toHaveCount(0);

  // Menu "…" secundário abre modal de nova categoria.
  await page.getByRole("button", { name: "Mais ações", exact: true }).click();
  await page.getByRole("menuitem", { name: "Nova categoria" }).click();
  const catModal = page.getByRole("dialog", { name: "Nova categoria" });
  await expect(catModal).toBeVisible();
  await catModal.getByLabel("Nome da categoria").fill("Presentes");
  await catModal.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Categoria criada.")).toBeVisible();

  // Alerta KPI de pedidos abertos leva para Pedidos já filtrado e abre drawer de detalhe.
  const openOrdersAlert = page.getByRole("button", { name: /pedidos abertos/i });
  await expect(openOrdersAlert).toBeVisible();
  await openOrdersAlert.click();
  await expect(page.getByRole("heading", { name: "Pedidos" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Pedidos abertos/ })).toBeVisible();
  await page.locator("tbody tr").first().click();
  await expect(page.getByRole("dialog", { name: /Detalhes do pedido/ })).toBeVisible();
  await page.getByRole("dialog", { name: /Detalhes do pedido/ }).getByRole("button", { name: "Fechar" }).first().click();

  // Catálogo MCP começa recolhido por grupo e expande sob demanda.
  await page.getByRole("button", { name: /Ferramentas/ }).click();
  const catalogGroup = page.getByRole("button", { name: /Catálogo e prateleira/ });
  await expect(catalogGroup).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText("list_categories")).toHaveCount(0);
  await catalogGroup.click();
  await expect(catalogGroup).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("list_categories")).toBeVisible();

  // Chave nova: toast acionavel copia e a caixa com a chave some da tela.
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Gerar chave" }).first().click();
  const keyModal = page.getByRole("dialog", { name: "Gerar chave" });
  await keyModal.getByLabel(/Nome da chave/).fill("assistente e2e");
  await keyModal.getByRole("button", { name: "Gerar chave" }).click();
  await expect(page.locator(".chave-nova")).toBeVisible();
  await expect(page.getByText("Chave MCP gerada.")).toBeVisible();
  await page.locator(".toast").getByRole("button", { name: "Copiar" }).click();
  await expect(page.locator(".chave-nova")).toHaveCount(0);
  await expect(page.getByText("Copiado.")).toBeVisible();

  // Mobile 390px sem overflow nas abas principais.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const label of [/Prateleira/, /Pedidos/, /Ferramentas/]) {
    await page.getByRole("button", { name: label }).click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  }
});
