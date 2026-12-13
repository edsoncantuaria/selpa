# Selpa

O catálogo e os pedidos da minha loja, com um servidor MCP oficial para o assistente que eu já uso consultar estoque e preço e montar pedidos — só com a minha confirmação.

![Landing da Selpa: campo azul-lagoa profundo com etiquetas de prateleira](docs/assets/landing-1440.png)

## O que eu faço com ela

- Arrumo a minha prateleira: produtos com foto, SKU, categoria, preço e estoque; minha loja com foto e logo.
- Gero chaves MCP com escopo (`catalog:read`, `orders:read`, `orders:write`), revogo quando quero e toda chamada fica registrada.
- Meu assistente busca na prateleira, prepara o pedido, me mostra o resumo e só cria com o meu sim (código de confirmação + chave de idempotência: repetir não duplica).
- Pedidos do painel ou do assistente caem na mesma lista, com a origem marcada e o estoque baixando em transação.
- Cobro por Pix (BR Code gerado localmente), Mercado Pago ou Stripe, em 1 a 12 vezes ou uma parte agora e o resto depois. Webhooks com assinatura verificada e idempotentes.
- Interface em português, inglês e espanhol, em primeira pessoa. Conta do dono com sessão HttpOnly, senha com scrypt, rate limit e recuperação por SMTP.

![Minha prateleira no painel](docs/assets/prateleira-1440.png)

![Meu trilho de ferramentas MCP](docs/assets/ferramentas-1440.png)

## Stack

Vue 3 + TypeScript (Vite); Hono no Node; SDK oficial MCP em TypeScript por Streamable HTTP (`/mcp`, chave Bearer) e stdio (`npm run mcp:stdio`); banco `node:sqlite`. Superfície MCP: 7 ferramentas, 3 recursos e 2 prompts.

## Como eu rodo

```bash
npm ci
npm run build
PORT=4173 SELPA_DB=data/selpa.db npm start
```

Abro `http://localhost:4173`, crio a minha conta e a minha loja, arrumo a prateleira e gero a chave MCP em **Ferramentas**. Cliente MCP por HTTP: aponto para `http://localhost:4173/mcp` com `Authorization: Bearer <minha chave>`. Por stdio: `SELPA_DB=data/selpa.db SELPA_MCP_TOKEN=<minha chave> npm run mcp:stdio`. Exemplo em `examples/mcp-client.json`.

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

`npm run build` + `npm start` atrás do meu proxy com HTTPS, `APP_URL` e `COOKIE_SECURE=true`, banco em volume persistente e webhooks apontando para a URL pública. Este repositório não faz deploy.

## Licença

MIT — veja `LICENSE`. English: `README.md` · Español: `README.es.md`.
