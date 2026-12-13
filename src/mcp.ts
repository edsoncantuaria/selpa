import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Db, McpKey, Store } from "./db.js";
import {
  audit, consumeConfirmation, createOrder, findProduct, getOrder, hasScope,
  issueConfirmation, listOrders, orderView, prepareOrder, productView, searchProducts,
  type Scope,
} from "./domain.js";
import { HttpError, money } from "./util.js";

export const MCP_CATALOG = {
  tools: [
    { name: "search_products", scope: "catalog:read", description: "Busco produtos na prateleira por nome, SKU ou categoria, com preço e estoque." },
    { name: "get_product", scope: "catalog:read", description: "Confiro um produto pelo SKU ou id: preço, estoque e descrição." },
    { name: "list_categories", scope: "catalog:read", description: "Listo as categorias da minha loja." },
    { name: "prepare_order", scope: "orders:write", description: "Monto o pedido e devolvo o resumo com um código de confirmação. Nada é criado ainda." },
    { name: "confirm_order", scope: "orders:write", description: "Confirmo com o código e a chave de idempotência: aí sim o pedido nasce e o estoque baixa." },
    { name: "get_order", scope: "orders:read", description: "Consulto um pedido pelo código, com itens, total e saldo." },
    { name: "list_orders", scope: "orders:read", description: "Listo os pedidos recentes, filtrando por estado se eu quiser." },
  ],
  resources: [
    { uri: "selpa://store", description: "Dados da minha loja." },
    { uri: "selpa://catalog", description: "Catálogo completo com preço e estoque." },
    { uri: "selpa://orders/{code}", description: "Um pedido pelo código." },
  ],
  prompts: [
    { name: "montar_pedido", description: "Guio o assistente a montar um pedido e pedir a minha confirmação." },
    { name: "conferir_estoque", description: "Guio o assistente a conferir estoque e preço antes de prometer prazo." },
  ],
};

const text = (value: unknown) => ({
  content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
});
const fail = (message: string) => ({ ...text(message), isError: true });

export function createMcpServer(db: Db, store: Store, key: McpKey): McpServer {
  const server = new McpServer({ name: "selpa", version: "1.0.0" });

  async function guard<T>(tool: string, scope: Scope, detail: string, fn: () => T): Promise<ReturnType<typeof text>> {
    const started = Date.now();
    try {
      if (!hasScope(key, scope)) throw new HttpError(403, `Esta chave não tem o escopo ${scope}. Peça para eu gerar outra chave no painel.`);
      const out = fn();
      audit(db, store.id, key.id, tool, true, detail, Date.now() - started);
      return text(out);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro inesperado.";
      audit(db, store.id, key.id, tool, false, `${detail} — ${message}`, Date.now() - started);
      return fail(message);
    }
  }

  server.tool("search_products", "Busco produtos na prateleira por nome, SKU ou categoria, com preço e estoque.",
    { query: z.string().optional(), category: z.string().optional(), in_stock_only: z.boolean().optional() },
    async ({ query, category, in_stock_only }) => guard("search_products", "catalog:read", query ?? "",
      () => searchProducts(db, store.id, query ?? "", category ?? "", in_stock_only ?? false).map((p) => productView(db, p))));

  server.tool("get_product", "Confiro um produto pelo SKU ou id: preço, estoque e descrição.",
    { ref: z.string().min(1) },
    async ({ ref }) => guard("get_product", "catalog:read", ref, () => {
      const product = findProduct(db, store.id, ref);
      if (!product) throw new HttpError(404, `Não encontrei ${ref} na prateleira.`);
      return productView(db, product);
    }));

  server.tool("list_categories", "Listo as categorias da minha loja.", {},
    async () => guard("list_categories", "catalog:read", "",
      () => db.all("SELECT id, name FROM categories WHERE store_id = ? ORDER BY name", store.id)));

  server.tool("prepare_order", "Monto o pedido e devolvo o resumo com um código de confirmação válido por 15 minutos. Nada é criado ainda: mostre o resumo e peça o sim de quem está comprando.",
    {
      customer_name: z.string().min(1), customer_contact: z.string().optional(),
      items: z.array(z.object({ product: z.string().min(1), qty: z.number().int().min(1) })).min(1),
    },
    async ({ customer_name, customer_contact, items }) => guard("prepare_order", "orders:write", customer_name, () => {
      const prepared = prepareOrder(db, store.id, customer_name, customer_contact ?? "",
        items.map((i) => ({ productId: i.product, qty: i.qty })));
      const confirmationToken = issueConfirmation(db, store.id, key.id, prepared);
      return {
        status: "aguardando_confirmacao", confirmation_token: confirmationToken, expires_in_minutes: 15,
        customer: prepared.customerName, total: money(prepared.totalCents), total_cents: prepared.totalCents,
        items: prepared.lines.map((l) => ({ sku: l.sku, name: l.name, qty: l.qty, unit: money(l.unitCents), subtotal: money(l.qty * l.unitCents) })),
        next_step: "Mostre este resumo, peça o sim e só então chame confirm_order com o código e uma chave de idempotência.",
      };
    }));

  server.tool("confirm_order", "Confirmo o pedido preparado: exige o código de confirmação e uma chave de idempotência (repetir com a mesma chave devolve o mesmo pedido, sem duplicar).",
    { confirmation_token: z.string().min(1), idempotency_key: z.string().min(4) },
    async ({ confirmation_token, idempotency_key }) => guard("confirm_order", "orders:write", idempotency_key, () => {
      const existing = listOrders(db, store.id).find((o) => o.idempotencyKey === idempotency_key);
      if (existing) return { status: "ja_criado", order: orderView(db, existing) };
      const prepared = consumeConfirmation(db, store.id, key.id, confirmation_token);
      const order = createOrder(db, store, prepared, "mcp", idempotency_key);
      return { status: "criado", order: orderView(db, order) };
    }));

  server.tool("get_order", "Consulto um pedido pelo código (ex.: #1001), com itens, total e saldo.",
    { code: z.string().min(1) },
    async ({ code }) => guard("get_order", "orders:read", code, () => {
      const order = getOrder(db, store.id, code);
      if (!order) throw new HttpError(404, `Não encontrei o pedido ${code}.`);
      return orderView(db, order);
    }));

  server.tool("list_orders", "Listo os pedidos recentes, filtrando por estado se eu quiser (novo, confirmado, separando, entregue, cancelado).",
    { status: z.string().optional() },
    async ({ status }) => guard("list_orders", "orders:read", status ?? "",
      () => listOrders(db, store.id, status ?? "").slice(0, 50).map((o) => orderView(db, o))));

  server.resource("store", "selpa://store", { mimeType: "application/json", description: "Dados da minha loja." },
    async (uri) => {
      audit(db, store.id, key.id, "resource:store", hasScope(key, "catalog:read"), "", 0);
      if (!hasScope(key, "catalog:read")) throw new Error("Esta chave não tem o escopo catalog:read.");
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify({ name: store.name, slug: store.slug, description: store.description, currency: store.currency }, null, 2) }] };
    });

  server.resource("catalog", "selpa://catalog", { mimeType: "application/json", description: "Catálogo completo com preço e estoque." },
    async (uri) => {
      audit(db, store.id, key.id, "resource:catalog", hasScope(key, "catalog:read"), "", 0);
      if (!hasScope(key, "catalog:read")) throw new Error("Esta chave não tem o escopo catalog:read.");
      const products = searchProducts(db, store.id).map((p) => productView(db, p));
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(products, null, 2) }] };
    });

  server.resource("order", new ResourceTemplate("selpa://orders/{code}", { list: undefined }),
    { mimeType: "application/json", description: "Um pedido pelo código." },
    async (uri, variables) => {
      audit(db, store.id, key.id, "resource:order", hasScope(key, "orders:read"), String(variables.code ?? ""), 0);
      if (!hasScope(key, "orders:read")) throw new Error("Esta chave não tem o escopo orders:read.");
      const order = getOrder(db, store.id, String(variables.code ?? ""));
      if (!order) throw new Error("Pedido não encontrado.");
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(orderView(db, order), null, 2) }] };
    });

  server.prompt("montar_pedido", "Guio o assistente a montar um pedido e pedir a minha confirmação.",
    { need: z.string().optional() },
    ({ need }) => ({
      messages: [{
        role: "user" as const,
        content: {
          type: "text" as const,
          text: `Quero comprar na ${store.name}${need ? `: ${need}` : ""}. Busque os produtos com search_products, confira preço e estoque, monte o pedido com prepare_order e me mostre o resumo com o total. Só chame confirm_order depois do meu sim, usando uma chave de idempotência nova.`,
        },
      }],
    }));

  server.prompt("conferir_estoque", "Guio o assistente a conferir estoque e preço antes de prometer prazo.",
    { product: z.string().optional() },
    ({ product }) => ({
      messages: [{
        role: "user" as const,
        content: {
          type: "text" as const,
          text: `Confira na ${store.name} o preço e o estoque${product ? ` de ${product}` : " do catálogo"} usando search_products ou get_product. Não prometa prazo nem desconto: responda só com o que a prateleira mostra.`,
        },
      }],
    }));

  return server;
}
