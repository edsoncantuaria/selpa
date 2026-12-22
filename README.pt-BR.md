# Selpa

Catálogo e pedidos da loja, com servidor MCP oficial para o assistente consultar estoque e preço e montar pedidos — nada é criado sem confirmação.

![Landing da Selpa](docs/assets/landing-inicial-1440.png)

## O que faz

- Catálogo com foto, SKU, categoria, preço e estoque; visões de estoque baixo e esgotados.
- Chaves MCP com escopo (`catalog:read`, `orders:read`, `orders:write`), revogáveis, e registro de cada chamada.
- O assistente busca no catálogo, prepara o pedido (`prepare_order`) e só cria depois da confirmação (`confirm_order`, com código e chave de idempotência — repetir não duplica).
- Pedidos do painel e do assistente ficam na mesma lista. Cancelar devolve o estoque e encerra cobranças pendentes; o valor pago continua registrado.
- Cobrança por Pix (BR Code, só BRL), Mercado Pago ou Stripe, total ou parcial, de 1 a 12 vezes. Mercado Pago e Stripe confirmam por webhook assinado; o Pix estático é confirmado à mão depois de conferir o extrato.
- Recibo por pedido: na tela, cópia, impressão e e-mail.
- Exportação dos dados da loja (JSON, sem senha nem chaves).
- Português, inglês e espanhol. Conta do dono com sessão HttpOnly, senha com scrypt, limite de tentativas e recuperação por e-mail.

![Catálogo](docs/assets/sistema-1440.png)

![Pedidos](docs/assets/pedidos-1440.png)

![Assistentes e chaves MCP](docs/assets/assistentes-1440.png)

As capturas usam dados de exemplo rotulados.

## O que não é

Um dono e uma loja por conta: sem perfis de equipe, frete, nota fiscal ou vitrine pública. Pedido não se edita depois de criado (cancelar e criar outro).

## Stack

Vue 3 + TypeScript (Vite), Hono em Node ≥ 22.5, `node:sqlite`, SDK MCP oficial por Streamable HTTP (`/mcp`) e stdio. Superfície MCP: 7 ferramentas, 3 recursos e 2 prompts.

## Como rodar

```bash
npm ci
npm run build
PORT=4173 SELPA_DB=data/selpa.db npm start
```

Abrir `http://localhost:4173`, criar a loja, cadastrar produtos e gerar uma chave em **Assistentes**.

MCP por HTTP: apontar o cliente para `http://localhost:4173/mcp` com `Authorization: Bearer <chave>`. Por stdio:

```bash
SELPA_DB=data/selpa.db SELPA_MCP_TOKEN=<chave> npm run mcp:stdio
```

Exemplo de cliente em `examples/mcp-client.json`.

## Configuração

O app lê variáveis de ambiente do processo (nomes em `.env.example`; ele não carrega arquivo `.env` sozinho).

| Variáveis | Uso | Sem elas |
|---|---|---|
| `PORT`, `SELPA_DB`, `APP_URL`, `COOKIE_SECURE` | servidor, banco, links, cookie | padrões locais |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | recuperação de senha e recibos | o envio falha com mensagem visível |
| `PIX_KEY`, `PIX_CITY` | cobrança Pix | a cobrança Pix é recusada |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | checkout Stripe e `/api/webhooks/stripe` | Stripe é recusado |
| `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` | Mercado Pago e `/api/webhooks/mercadopago` | Mercado Pago é recusado |

## Desenvolvimento

```bash
npm run check       # tipos + lint
npm test            # Vitest, com cliente MCP real
npm run build
npm run test:e2e    # Playwright: jornada completa, MCP por HTTP e stdio, celular
npm run screenshots # capturas/, docs/assets/ e web/public/og.png
```

Provedores de pagamento e e-mail só têm dublê nos testes.

## Deploy

`npm run build` e `npm start` atrás de um proxy reverso com HTTPS; definir `APP_URL` com o endereço público https, manter `SELPA_DB` em volume persistente, copiar esse arquivo como backup e cadastrar as URLs de webhook nos provedores. Este repositório não publica nada.

## Licença

MIT — ver `LICENSE`. [English](README.md) · [Español](README.es.md)
