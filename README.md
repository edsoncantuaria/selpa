# Selpa

My store catalog and orders, with an official MCP server so the assistant I already use can check stock and price and build orders — only with my confirmation.

![Selpa landing: deep lagoon field with shelf price tags](docs/assets/landing-1440.png)

## What I do with it

- I stock my shelf: products with photo, SKU, category, price and stock; my store with photo and logo.
- I create scoped MCP keys (`catalog:read`, `orders:read`, `orders:write`), revoke them whenever I want, and every tool call is logged.
- My assistant searches the shelf (`search_products`, `get_product`, `list_categories`), prepares an order (`prepare_order`), shows me the summary and only creates it after my yes (`confirm_order` with a confirmation code and an idempotency key — repeating it never duplicates the order).
- Orders from the panel or from the assistant land in the same list, with source marked and stock decremented in a transaction.
- I charge by Pix (BR Code generated locally), Mercado Pago or Stripe, in 1–12 installments or part now and the rest later. Webhooks are signature-verified and idempotent.
- Interface in Portuguese, English and Spanish, written in first person. Owner account with HttpOnly session, scrypt password hashing, rate limits and SMTP password recovery.

![My shelf in the panel](docs/assets/prateleira-1440.png)

![My MCP tool rail: scoped keys and tool catalog](docs/assets/ferramentas-1440.png)

## Stack

Vue 3 + TypeScript (Vite) front end; Hono on Node; official MCP TypeScript SDK (`@modelcontextprotocol/sdk`) over Streamable HTTP (`/mcp`, Bearer key) and stdio (`npm run mcp:stdio`); `node:sqlite` database. MCP surface: 7 tools, 3 resources (`selpa://store`, `selpa://catalog`, `selpa://orders/{code}`) and 2 prompts (`montar_pedido`, `conferir_estoque`).

## Run it

```bash
npm ci
npm run build
PORT=4173 SELPA_DB=data/selpa.db npm start
```

Open `http://localhost:4173`, create my account and my store, stock the shelf and create an MCP key in **Tools**.

Connect an MCP client over HTTP: point it to `http://localhost:4173/mcp` with header `Authorization: Bearer <my key>`. Local stdio client:

```bash
SELPA_DB=data/selpa.db SELPA_MCP_TOKEN=<my key> npm run mcp:stdio
```

See `examples/mcp-client.json` for a client snippet.

## Configure

Copy `.env.example` to `.env` in my deployment environment (the app reads process environment variables):

- `PORT`, `SELPA_DB`, `APP_URL`, `COOKIE_SECURE`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` — password recovery e-mail (without SMTP, recovery fails visibly)
- `PIX_KEY`, `PIX_CITY` — Pix charges
- `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` — Stripe checkout + signed webhook at `/api/webhooks/stripe`
- `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` — Mercado Pago preference + signed webhook at `/api/webhooks/mercadopago`

## Develop

```bash
npm run check       # typecheck + lint
npm test            # Vitest, incl. a real MCP client against the local server
npm run build
npm run test:e2e    # Playwright: full flow, MCP over HTTP and stdio, 390–1440 widths
npm run screenshots # capturas/ in 4 widths + docs/assets
```

Everything runs from a clean clone with no secrets and no external network: payment and e-mail providers are doubled in tests only.

## Deploy

Run `npm run build` and `npm start` behind my reverse proxy with HTTPS, set `APP_URL` and `COOKIE_SECURE=true`, keep `data/selpa.db` on a persistent volume and point the payment webhooks to my public URL. No deploy is performed by this repository.

## License

MIT — see `LICENSE`. Portuguese: `README.pt-BR.md` · Español: `README.es.md`.
