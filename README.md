# Selpa

Store catalog and orders, with an official MCP server so an assistant can check stock and price and build orders — nothing is created without confirmation.

![Selpa landing](docs/assets/landing-inicial-1440.png)

## What it does

- Catalog with photo, SKU, category, price and stock; low and out-of-stock views.
- Scoped, revocable MCP keys (`catalog:read`, `orders:read`, `orders:write`) and a log of every call.
- The assistant searches the catalog, prepares an order (`prepare_order`) and only creates it after confirmation (`confirm_order`, with a confirmation code and an idempotency key — repeating never duplicates).
- Panel and assistant orders land in one list. Cancelling returns stock and closes pending charges; paid amounts stay recorded.
- Charges by Pix (BR Code, BRL only), Mercado Pago or Stripe, full or partial, 1–12 installments. Mercado Pago and Stripe confirm by signed webhook; static Pix is confirmed by hand after checking the statement.
- Receipt per order: on screen, copy, print and e-mail.
- Store data export (JSON, without passwords or keys).
- English, Portuguese and Spanish. Owner account with HttpOnly session, scrypt hashing, rate limits and e-mail password recovery.

![Catalog](docs/assets/sistema-1440.png)

![Orders](docs/assets/pedidos-1440.png)

![Assistants and MCP keys](docs/assets/assistentes-1440.png)

Screenshots use labelled sample data.

## What it is not

One owner and one store per account: no staff roles, shipping, tax documents or public storefront. An order cannot be edited after creation (cancel and create another).

## Stack

Vue 3 + TypeScript (Vite), Hono on Node ≥ 22.5, `node:sqlite`, official MCP TypeScript SDK over Streamable HTTP (`/mcp`) and stdio. MCP surface: 7 tools, 3 resources and 2 prompts.

## Run it

```bash
npm ci
npm run build
PORT=4173 SELPA_DB=data/selpa.db npm start
```

Open `http://localhost:4173`, create the store, add products and create a key under **Assistants**.

MCP over HTTP: point the client to `http://localhost:4173/mcp` with `Authorization: Bearer <key>`. Over stdio:

```bash
SELPA_DB=data/selpa.db SELPA_MCP_TOKEN=<key> npm run mcp:stdio
```

Client snippet in `examples/mcp-client.json`.

## Configure

The app reads process environment variables (names in `.env.example`; it does not load `.env` files by itself).

| Variables | Used for | Without them |
|---|---|---|
| `PORT`, `SELPA_DB`, `APP_URL`, `COOKIE_SECURE` | server, database, links, cookie | local defaults |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | password recovery and receipts | sending fails with a visible message |
| `PIX_KEY`, `PIX_CITY` | Pix charges | Pix charge is refused |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe checkout and `/api/webhooks/stripe` | Stripe is refused |
| `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` | Mercado Pago and `/api/webhooks/mercadopago` | Mercado Pago is refused |

## Develop

```bash
npm run check       # typecheck + lint
npm test            # Vitest, including a real MCP client
npm run build
npm run test:e2e    # Playwright: full journey, MCP over HTTP and stdio, mobile
npm run screenshots # capturas/, docs/assets/ and web/public/og.png
```

Payment and e-mail providers are doubled in tests only.

## Deploy

`npm run build`, then `npm start` behind an HTTPS reverse proxy; set `APP_URL` to the public https address, keep `SELPA_DB` on a persistent volume, back that file up and register the webhook URLs with the providers. This repository does not deploy anything.

## License

MIT — see `LICENSE`. [Português](README.pt-BR.md) · [Español](README.es.md)
