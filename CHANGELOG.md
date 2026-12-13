# Changelog

## Não publicada

- Refino da landing: produtos de exemplo com desenho SVG em linha próprio (saco de café, caneca, caderno pautado, vela) sobre fundo tintado da lagoa, etiquetas de preço de canto cortado sobrepostas à tábua (com furo) e segunda tábua descentrada na composição.
- Hero em display Outfit com título maior e CTA primário "Criar loja" em ciano-etiqueta com tinta escura (AA); "Acessar loja" segue secundário. Prateleira sobe para a primeira tela em desktop e celular.
- Títulos de seção no sistema tipográfico display; etiquetas do trilho MCP penduradas de verdade (gancho no trilho, fio e furo na etiqueta) e pedido vazio desenhado como etiqueta em branco no painel de demonstração.
- Identidade visual aplicada: campo azul-lagoa na landing com prateleira real (tábua com sombra) e etiquetas de preço de canto cortado em ciano; fonte Outfit.
- Trilho de ferramentas MCP interativo na landing: buscar acende o produto na prateleira, preparar monta o pedido ao lado, confirmar exige clique (selo assenta) e repetir não duplica (idempotência à vista).
- Painel logado: trilho de ferramentas à esquerda em lagoa com ícones e rótulos, barra inferior no celular; etiquetas de canto cortado no catálogo.
- Mobile 390: prateleira vira pilha de tábuas e o trilho vira faixa horizontal rolável logo após a prateleira.

## 1.0.0 — 2026-12-12

- Store catalog and orders panel (Vue 3 + Hono + node:sqlite), trilingual first-person interface.
- Official MCP server over Streamable HTTP and stdio: 7 tools, 3 resources, 2 prompts, scoped revocable keys, audit log, two-step order confirmation with idempotency.
- Pix, Mercado Pago and Stripe charges with 1–12 installments, partial payments and signed webhooks.
