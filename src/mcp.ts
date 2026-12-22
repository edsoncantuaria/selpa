import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Db, McpKey, Store } from "./db.js";
import {
  audit, consumeConfirmation, createOrder, findOrderByKey, findProduct, getOrder, hasScope,
  issueConfirmation, listOrders, orderView, prepareOrder, productView, searchProducts,
  type Scope,
} from "./domain.js";
import { HttpError, money } from "./util.js";

export const MCP_CATALOG = {
  tools: [
    { name: "search_products", scope: "catalog:read", description: "Busca de produtos no catálogo por nome, SKU ou categoria, com preço e estoque." },
    { name: "get_product", scope: "catalog:read", description: "Consulta de um produto pelo SKU ou id: preço, estoque e descrição." },
    { name: "list_categories", scope: "catalog:read", description: "Lista as categorias da loja." },
    { name: "prepare_order", scope: "orders:write", description: "Montagem do pedido com resumo e código de confirmação. Nada é criado ainda." },
    { name: "confirm_order", scope: "orders:write", description: "Confirmação com o código e a chave de idempotência: aí sim o pedido nasce e o estoque baixa." },
    { name: "get_order", scope: "orders:read", description: "Consulta de um pedido pelo código, com itens, total e saldo." },
    { name: "list_orders", scope: "orders:read", description: "Lista os pedidos recentes, com filtro opcional por estado." },
  ],
  resources: [
    { uri: "selpa://store", description: "Dados da loja." },
    { uri: "selpa://catalog", description: "Catálogo completo com preço e estoque." },
    { uri: "selpa://orders/{code}", description: "Um pedido pelo código." },
  ],
  prompts: [
    { name: "montar_pedido", description: "Guia para montar um pedido e pedir confirmação." },
    { name: "conferir_estoque", description: "Guia para o assistente conferir estoque e preço antes de prometer prazo." },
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
      if (!hasScope(key, scope)) throw new HttpError(403, `Esta chave não tem o escopo ${scope}. Solicitar outra chave no painel.`);
      const out = fn();
      audit(db, store.id, key.id, tool, true, detail, Date.now() - started);
      return text(out);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro inesperado.";
      audit(db, store.id, key.id, tool, false, `${detail} — ${message}`, Date.now() - started);
      return fail(message);
    }
  }

  server.tool("search_products", "Busca de produtos no catálogo por nome, SKU ou categoria, com preço e estoque.",
    { query: z.string().optional(), category: z.string().optional(), in_stock_only: z.boolean().optional() },
    async ({ query, category, in_stock_only }) => guard("search_products", "catalog:read", query ?? "",
      () => searchProducts(db, store.id, query ?? "", category ?? "", in_stock_only ?? false).map((p) => productView(db, p, store.currency))));

  server.tool("get_product", "Consulta de um produto pelo SKU ou id: preço, estoque e descrição.",
    { ref: z.string().min(1) },
    async ({ ref }) => guard("get_product", "catalog:read", ref, () => {
      const product = findProduct(db, store.id, ref);
      if (!product) throw new HttpError(404, `Produto ${ref} não encontrado no catálogo.`);
      return productView(db, product, store.currency);
    }));

  server.tool("list_categories", "Lista as categorias da loja.", {},
    async () => guard("list_categories", "catalog:read", "",
      () => db.all("SELECT id, name FROM categories WHERE store_id = ? ORDER BY name", store.id)));

  server.tool("prepare_order", "Montagem do pedido com resumo e código de confirmação válido por 15 minutos. Nada é criado ainda: mostrar o resumo e pedir confirmação explícita do cliente.",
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
        customer: prepared.customerName, total: money(prepared.totalCents, store.currency), total_cents: prepared.totalCents,
        items: prepared.lines.map((l) => ({ sku: l.sku, name: l.name, qty: l.qty, unit: money(l.unitCents, store.currency), subtotal: money(l.qty * l.unitCents, store.currency) })),
        next_step: "Mostre este resumo, peça o sim e só então chame confirm_order com o código e uma chave de idempotência.",
      };
    }));

  server.tool("confirm_order", "Confirmação do pedido preparado: exige o código de confirmação e uma chave de idempotência (repetir com a mesma chave devolve o mesmo pedido, sem duplicar).",
    { confirmation_token: z.string().min(1), idempotency_key: z.string().min(4) },
    async ({ confirmation_token, idempotency_key }) => guard("confirm_order", "orders:write", idempotency_key, () => {
      const existing = findOrderByKey(db, store.id, idempotency_key);
      if (existing) return { status: "ja_criado", order: orderView(db, existing, store.currency) };
      const prepared = consumeConfirmation(db, store.id, key.id, confirmation_token);
      const order = createOrder(db, store, prepared, "mcp", idempotency_key);
      return { status: "criado", order: orderView(db, order, store.currency) };
    }));

  server.tool("get_order", "Consulta de um pedido pelo código (ex.: #1001), com itens, total e saldo.",
    { code: z.string().min(1) },
    async ({ code }) => guard("get_order", "orders:read", code, () => {
      const order = getOrder(db, store.id, code);
      if (!order) throw new HttpError(404, `Pedido ${code} não encontrado.`);
      return orderView(db, order, store.currency);
    }));

  server.tool("list_orders", "Lista os pedidos recentes, com filtro opcional por estado (novo, confirmado, separando, entregue, cancelado).",
    { status: z.string().optional() },
    async ({ status }) => guard("list_orders", "orders:read", status ?? "",
      () => listOrders(db, store.id, status ?? "").slice(0, 50).map((o) => orderView(db, o, store.currency))));

  server.resource("store", "selpa://store", { mimeType: "application/json", description: "Dados da loja." },
    async (uri) => {
      audit(db, store.id, key.id, "resource:store", hasScope(key, "catalog:read"), "", 0);
      if (!hasScope(key, "catalog:read")) throw new Error("Esta chave não tem o escopo catalog:read.");
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify({ name: store.name, slug: store.slug, description: store.description, currency: store.currency }, null, 2) }] };
    });

  server.resource("catalog", "selpa://catalog", { mimeType: "application/json", description: "Catálogo completo com preço e estoque." },
    async (uri) => {
      audit(db, store.id, key.id, "resource:catalog", hasScope(key, "catalog:read"), "", 0);
      if (!hasScope(key, "catalog:read")) throw new Error("Esta chave não tem o escopo catalog:read.");
      const products = searchProducts(db, store.id).map((p) => productView(db, p, store.currency));
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(products, null, 2) }] };
    });

  server.resource("order", new ResourceTemplate("selpa://orders/{code}", { list: undefined }),
    { mimeType: "application/json", description: "Um pedido pelo código." },
    async (uri, variables) => {
      audit(db, store.id, key.id, "resource:order", hasScope(key, "orders:read"), String(variables.code ?? ""), 0);
      if (!hasScope(key, "orders:read")) throw new Error("Esta chave não tem o escopo orders:read.");
      const order = getOrder(db, store.id, String(variables.code ?? ""));
      if (!order) throw new Error("Pedido não encontrado.");
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(orderView(db, order, store.currency), null, 2) }] };
    });

  server.prompt("montar_pedido", "Guia para montar um pedido e pedir confirmação.",
    { need: z.string().optional() },
    ({ need }) => ({
      messages: [{
        role: "user" as const,
        content: {
          type: "text" as const,
          text: `Montar um pedido na ${store.name}${need ? ` para: ${need}` : ""}. Buscar os produtos com search_products, conferir preço e estoque, montar o pedido com prepare_order e apresentar o resumo com o total. Só chamar confirm_order depois da confirmação explícita do cliente, usando uma chave de idempotência nova.`,
        },
      }],
    }));

  server.prompt("conferir_estoque", "Guia para o assistente conferir estoque e preço antes de prometer prazo.",
    { product: z.string().optional() },
    ({ product }) => ({
      messages: [{
        role: "user" as const,
        content: {
          type: "text" as const,
          text: `Conferir na ${store.name} o preço e o estoque${product ? ` de ${product}` : " do catálogo"} usando search_products ou get_product. Não prometer prazo nem desconto: responder só com o que o catálogo mostra.`,
        },
      }],
    }));

  return server;
}
