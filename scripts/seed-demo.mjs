import { readFileSync } from "node:fs";

// Dados de exemplo rotulados, só para capturas e e2e locais. Fotos: web/src/assets/produtos/CREDITOS.md.
const photo = (name) =>
  `data:image/jpeg;base64,${readFileSync(new URL(`../web/src/assets/produtos/${name}.jpg`, import.meta.url)).toString("base64")}`;

export async function seedDemo(base) {
  let cookie = "";
  async function call(path, method = "GET", body) {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${path}: ${data.error ?? res.status}`);
    return data;
  }
  await call("/api/auth/register", "POST", {
    name: "Lia Prado", email: "lia@lojadala.example", password: "demonstracao-1", storeName: "Loja da Lia",
  });
  await call("/api/store", "PUT", {
    name: "Loja da Lia", description: "Mercearia e papelaria do bairro, com pedido pelo assistente.",
    logo: "", photo: "", currency: "BRL",
  });
  const mercearia = (await call("/api/categories", "POST", { name: "Mercearia" })).category;
  const papelaria = (await call("/api/categories", "POST", { name: "Papelaria" })).category;
  const products = [
    { sku: "CAF-500", name: "Café em grãos 500 g", description: "Torra média, moído na hora se pedir.", priceCents: 4990, stock: 18, categoryId: mercearia.id, photo: photo("cafe"), active: true },
    { sku: "CAN-01", name: "Caneca de cerâmica", description: "300 ml, esmalte fosco.", priceCents: 3500, stock: 7, categoryId: mercearia.id, photo: photo("caneca"), active: true },
    { sku: "CAD-A5", name: "Caderno pautado A5", description: "96 folhas, capa dura.", priceCents: 2790, stock: 2, categoryId: papelaria.id, photo: "", active: true },
    { sku: "VEL-BA", name: "Vela de baunilha", description: "Cera vegetal, 180 g.", priceCents: 4200, stock: 0, categoryId: mercearia.id, photo: "", active: true },
    { sku: "MEL-300", name: "Mel silvestre 300 g", description: "Produtor local.", priceCents: 3890, stock: 12, categoryId: mercearia.id, photo: photo("mel"), active: true },
    { sku: "LAP-12", name: "Lápis de cor, caixa com 12", description: "Ponta macia.", priceCents: 2490, stock: 25, categoryId: papelaria.id, photo: "", active: true },
  ];
  const created = [];
  for (const product of products) created.push((await call("/api/products", "POST", product)).product);
  await call("/api/orders", "POST", {
    customerName: "Marta Souza", customerContact: "marta@exemplo.com",
    items: [{ productId: created[0].id, qty: 2 }, { productId: created[1].id, qty: 1 }],
  });
  const key = await call("/api/mcp-keys", "POST", {
    name: "assistente", scopes: ["catalog:read", "orders:read", "orders:write"],
  });
  return { cookie, mcpToken: key.token, products: created };
}
