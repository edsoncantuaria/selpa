# Selpa

Catálogo e pedidos da loja, com servidor MCP oficial para o assistente consultar estoque e preço e montar pedidos — só com confirmação.

![Landing da Selpa](docs/assets/landing-1440.png)

## O que dá para fazer

- Prateleira organizada: produtos com foto, SKU, categoria, preço e estoque; loja com foto e logo.
- Chaves MCP com escopo (`catalog:read`, `orders:read`, `orders:write`), revogáveis a qualquer momento, com toda chamada registrada.
- O assistente busca na prateleira, prepara o pedido, mostra o resumo e só cria com confirmação (código de confirmação + chave de idempotência: repetir não duplica).
- Pedidos do painel ou do assistente caem na mesma lista, com a origem marcada e o estoque baixando em transação.
- Cobrança por Pix (BR Code gerado localmente), Mercado Pago ou Stripe, em 1 a 12 vezes ou uma parte agora e o resto depois. Webhooks com assinatura verificada e idempotentes.
- Interface em português, inglês e espanhol, impessoal. Conta do dono com sessão HttpOnly, senha com scrypt, rate limit e recuperação por SMTP.
- Identidade visual em azul-lagoa: landing prateleira com produtos de exemplo desenhados em linha sobre fundo tintado, etiquetas de preço de canto cortado sobrepostas à tábua e CTA primário "Criar loja" em ciano sob título display; o trilho de ferramentas MCP pendura as etiquetas por gancho e furo e o pedido vazio aparece como etiqueta em branco (buscar acende o produto, preparar monta o pedido ao lado, confirmar exige clique e repetir não duplica); trilho à esquerda no painel e fonte Outfit.

![Prateleira no painel](docs/assets/prateleira-1440.png)

![Ferramentas MCP](docs/assets/ferramentas-1440.png)

## Stack

Vue 3 + TypeScript (Vite); Hono no Node; SDK oficial MCP em TypeScript por Streamable HTTP (`/mcp`, chave Bearer) e stdio (`npm run mcp:stdio`); banco `node:sqlite`. Superfície MCP: 7 ferramentas, 3 recursos e 2 prompts.

## Como rodar

```bash
npm ci
npm run build
PORT=4173 SELPA_DB=data/selpa.db npm start
```

Abrir `http://localhost:4173`, criar conta e loja, arrumar a prateleira e gerar a chave MCP em **Ferramentas**. Cliente MCP por HTTP: apontar para `http://localhost:4173/mcp` com `Authorization: Bearer <chave>`. Por stdio: `SELPA_DB=data/selpa.db SELPA_MCP_TOKEN=<chave> npm run mcp:stdio`. Exemplo em `examples/mcp-client.json`.

## Configuração

Variáveis de ambiente (modelo em `.env.example`): `PORT`, `SELPA_DB`, `APP_URL`, `COOKIE_SECURE`, `SMTP_*` (recuperação de senha; sem SMTP, falha visível), `PIX_KEY`/`PIX_CITY`, `STRIPE_SECRET_KEY`/`STRIPE_WEBHOOK_SECRET`, `MERCADOPAGO_ACCESS_TOKEN`/`MERCADOPAGO_WEBHOOK_SECRET`.

## Desenvolvimento

```bash
npm run check
npm test
npm run build
npm run test:e2e
npm run screenshots
```

Tudo roda de um clone limpo, sem segredo e sem rede externa: provedores de pagamento e e-mail têm dublês só nos testes.

## Deploy

`npm run build` + `npm start` atrás de proxy com HTTPS, `APP_URL` e `COOKIE_SECURE=true`, banco em volume persistente e webhooks apontando para a URL pública. Este repositório não faz deploy.

## Licença

MIT — veja `LICENSE`. English: `README.md` · Español: `README.es.md`.
