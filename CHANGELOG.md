# Changelog

## Não publicada

- Identidade visual aplicada: campo azul-lagoa na landing com prateleira real (tábua com sombra) e etiquetas de preço de canto cortado em ciano; fonte Outfit.
- Trilho de ferramentas MCP interativo na landing: buscar acende o produto na prateleira, preparar monta o pedido ao lado, confirmar exige clique (selo assenta) e repetir não duplica (idempotência à vista).
- Painel logado: trilho de ferramentas à esquerda em lagoa com ícones e rótulos, barra inferior no celular; etiquetas de canto cortado no catálogo.
- Mobile 390: prateleira vira pilha de tábuas e o trilho vira faixa horizontal rolável logo após a prateleira.

## 1.0.0 — 2026-12-12

- Store catalog and orders panel (Vue 3 + Hono + node:sqlite), trilingual first-person interface.
- Official MCP server over Streamable HTTP and stdio: 7 tools, 3 resources, 2 prompts, scoped revocable keys, audit log, two-step order confirmation with idempotency.
- Pix, Mercado Pago and Stripe charges with 1–12 installments, partial payments and signed webhooks.
