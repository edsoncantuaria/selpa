import { expect, test, type Page } from "@playwright/test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const BASE = "http://127.0.0.1:4179";

const overflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const area = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Selpa" }).locator("button:visible", { hasText: name });
const sub = (page: Page, name: string) => page.locator(".subnav").getByRole("button", { name, exact: true });
const cta = (page: Page, name: string) => page.locator(".cta-contexto").getByRole("button", { name });

async function watchNative(page: Page, errors: string[]): Promise<void> {
  page.on("dialog", (dialog) => { errors.push(`diálogo nativo: ${dialog.message()}`); void dialog.dismiss(); });
  page.on("pageerror", (err) => errors.push(String(err)));
}

test("landing: três idiomas, fluxo com confirmação e sem overflow", async ({ page }) => {
  const errors: string[] = [];
  await watchNative(page, errors);
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
  await page.goto("/");
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole("heading", { level: 1 })).toContainText("confirms before closing");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  }
  const confirm = page.getByRole("button", { name: /Confirm order/ });
  await expect(confirm).toBeDisabled();
  await page.getByRole("button", { name: /Prepare order/ }).click();
  await expect(page.locator(".proof-slip")).toContainText("Awaiting confirmation");
  await confirm.click();
  await expect(page.locator(".proof-slip")).toContainText("Order created");
  await page.getByRole("button", { name: /Repeat confirmation/ }).click();
  await expect(page.locator(".proof-slip")).toContainText("Already created");

  await page.getByRole("button", { name: /Language/ }).click();
  await page.getByRole("option", { name: "Español (España)" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("confirma antes de cerrar");
  await page.getByRole("button", { name: /Language/ }).click();
  await page.getByRole("option", { name: "Português (Brasil)" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("confirma antes de fechar");
  expect(errors).toEqual([]);
});

test("jornada completa: conta, produto, assistente, cobrança, recibo e cancelamento", async ({ page }) => {
  const errors: string[] = [];
  await watchNative(page, errors);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => localStorage.setItem("selpa-locale", "pt"));
  await page.goto("/");

  // Cadastro com erro explicado pelo próprio produto, sem balão do navegador.
  await page.getByRole("button", { name: "Criar loja" }).first().click();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("alert")).toContainText("Informe o nome.");
  await page.getByLabel("Nome", { exact: true }).fill("Rosa Lima");
  await page.getByLabel("Nome da loja").fill("Empório Rosa");
  await page.getByLabel("E-mail").fill("rosa@emporio.example");
  await page.getByLabel("Senha").fill("balcao-seguro-1");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { name: "Catálogo" })).toBeVisible();
  await expect(page.getByText("Nenhum produto ainda")).toBeVisible();

  // Produto com foto.
  await cta(page, "Adicionar produto").click();
  const drawer = page.getByRole("dialog", { name: "Adicionar produto" });
  await drawer.locator('input[type="file"]').setInputFiles("web/src/assets/produtos/mel.jpg");
  await expect(drawer.getByRole("img")).toBeVisible();
  await drawer.getByLabel("Nome do produto").fill("Mel da serra");
  await drawer.getByLabel("SKU").fill("MEL-01");
  await drawer.getByLabel(/Preço/).fill("38,90");
  await drawer.getByRole("textbox", { name: "Estoque" }).fill("5");
  await drawer.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Produto salvo.")).toBeVisible();
  await expect(page.locator(".resource-row")).toContainText("5 em estoque");

  // Chave MCP criada no painel.
  await area(page, "Assistentes").click();
  await cta(page, "Gerar chave").click();
  const keyModal = page.getByRole("dialog", { name: "Gerar chave" });
  await keyModal.getByLabel(/Nome da chave/).fill("balcão");
  await keyModal.getByRole("checkbox", { name: /orders:write/ }).click();
  await keyModal.getByRole("button", { name: "Gerar chave" }).click();
  const mcpToken = (await page.locator(".chave-nova code").innerText()).trim();

  // Cliente MCP real por HTTP: consulta, prepara e confirma.
  const client = new Client({ name: "e2e-selpa", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${mcpToken}` } },
  }));
  const prepared = await client.callTool({ name: "prepare_order", arguments: { customer_name: "Rui Almeida", items: [{ product: "MEL-01", qty: 2 }] } });
  const confirmationToken = /cfm_[\w-]+/.exec(JSON.stringify(prepared.content))?.[0];
  expect(confirmationToken).toBeTruthy();
  const confirmed = await client.callTool({ name: "confirm_order", arguments: { confirmation_token: confirmationToken, idempotency_key: "e2e-rui-1" } });
  expect(JSON.stringify(confirmed.content)).toContain("criado");
  await client.close();

  // E por stdio, contra o mesmo banco.
  const stdio = new Client({ name: "e2e-stdio", version: "1.0.0" });
  await stdio.connect(new StdioClientTransport({
    command: "node", args: ["dist/mcp-stdio.js"],
    env: { ...(process.env as Record<string, string>), SELPA_DB: "/tmp/selpa-e2e.db", SELPA_MCP_TOKEN: mcpToken },
  }));
  expect(JSON.stringify((await stdio.callTool({ name: "search_products", arguments: { query: "mel" } })).content)).toContain("MEL-01");
  await stdio.close();

  // Pedido no painel, cobrança parcial e confirmação do Pix.
  await area(page, "Pedidos").click();
  await expect(page.locator("tbody tr")).toContainText("Rui Almeida");
  await expect(page.locator("tbody tr")).toContainText("assistente (MCP)");
  await page.getByRole("button", { name: "Cobrar" }).click();
  const charge = page.getByRole("dialog", { name: /Cobrar/ });
  await charge.getByLabel("Valor").fill("10,00");
  await charge.getByRole("button", { name: "Gerar cobrança" }).click();
  await expect(charge.getByText(/br\.gov\.bcb\.pix/)).toBeVisible();
  await charge.getByRole("button", { name: "Fechar" }).last().click();

  await page.locator("tbody tr").click();
  const detail = page.getByRole("dialog", { name: /Detalhes do pedido/ });
  await detail.getByRole("button", { name: "Confirmar recebimento" }).click();
  await page.getByRole("dialog", { name: "Confirmar recebimento Pix" }).getByRole("button", { name: "Confirmar recebimento" }).click();
  await expect(detail.locator(".selo", { hasText: "pago" })).toBeVisible();
  await expect(detail).toContainText(/R\$\s10,00 \/ R\$\s67,80/);

  // Recibo por cima da gaveta; sem SMTP a falha é visível.
  await detail.getByRole("button", { name: "Recibo" }).click();
  const receipt = page.getByRole("dialog", { name: "Recibo do pedido" });
  await expect(receipt.locator(".recibo-folha")).toContainText("Mel da serra");
  await receipt.getByRole("button", { name: /Enviar por e-mail/ }).click();
  await expect(receipt.getByRole("alert")).toContainText("SMTP_HOST");
  await page.keyboard.press("Escape");
  await expect(receipt).toHaveCount(0);
  await expect(detail).toBeVisible();

  // Cancelar pede confirmação e preserva o valor pago.
  await detail.getByRole("button", { name: "Estado" }).click();
  await detail.getByRole("option", { name: "cancelado" }).click();
  await page.getByRole("dialog", { name: /Cancelar pedido/ }).getByRole("button", { name: "Cancelar pedido" }).click();
  await expect(page.getByText("Estado atualizado.")).toBeVisible();
  await expect(detail).toContainText(/R\$\s10,00/);
  await detail.getByRole("button", { name: "Fechar" }).first().click();

  // Persistência após recarregar, estoque devolvido e auditoria.
  await page.reload();
  await expect(page.locator(".resource-row")).toContainText("5 em estoque");
  await area(page, "Assistentes").click();
  await sub(page, "Chamadas").click();
  await expect(page.getByRole("cell", { name: /confirm_order/ })).toBeVisible();

  // Ajustes: integrações lidas do ambiente e perfil salvo pelo CTA.
  await area(page, "Ajustes").click();
  await cta(page, "Salvar loja").click();
  await expect(page.getByText("Loja salva.")).toBeVisible();
  await sub(page, "Integrações").click();
  await expect(page.locator(".integracao", { hasText: "Pix" }).first()).toContainText("Configurado");
  await expect(page.locator(".integracao", { hasText: "SMTP" })).toContainText("Não configurado");

  // Busca global por atalho.
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog", { name: "Busca global" }).getByRole("textbox").fill("mel");
  await page.getByRole("button", { name: /Mel da serra/ }).click();
  await expect(page.getByRole("heading", { name: "Catálogo" })).toBeVisible();

  // Celular: quatro áreas sem overflow e erro da API no idioma escolhido.
  await page.setViewportSize({ width: 390, height: 844 });
  for (const name of ["Catálogo", "Pedidos", "Assistentes", "Ajustes"]) {
    await area(page, name).click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  }
  await page.getByRole("button", { name: /Language/ }).click();
  await page.getByRole("option", { name: "English (United States)" }).click();
  await area(page, "Catalog").click();
  await cta(page, "Add product").click();
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Enter the");

  expect(errors).toEqual([]);
});
