# Selpa

Store catalog and orders, with an official MCP server so the assistant can check stock and price and build orders — only with confirmation.

![Selpa landing](docs/assets/landing-1440.png)

## What it does

- Organized shelf: products with photo, SKU, category, price and stock; store with photo and logo.
- Scoped MCP keys (`catalog:read`, `orders:read`, `orders:write`), revocable at any time, with every tool call logged.
- The assistant searches the shelf (`search_products`, `get_product`, `list_categories`), prepares an order (`prepare_order`), shows the summary and only creates it after confirmation (`confirm_order` with a confirmation code and an idempotency key — repeating it never duplicates the order).
- Orders from the panel or from the assistant land in the same list, with source marked and stock decremented in a transaction.
- Charging by Pix (BR Code generated locally), Mercado Pago or Stripe, in 1–12 installments or part now and the rest later. Webhooks are signature-verified and idempotent.
- Interface in Portuguese, English and Spanish, impersonal copy. Owner account with HttpOnly session, scrypt password hashing, rate limits and SMTP password recovery.
- Visual identity in lagoon blue: landing shelf with line-drawn example products on a tinted backdrop, cut-corner price tags overlapping the board and a primary ciano "Create store" button under a display headline; the MCP tool rail hangs its labels from hooks and the empty order is drawn as a blank tag (picking a tool runs the demonstration: search lights the product, prepare drafts the order beside it, confirmation requires a click and repeating never duplicates); left tool rail in the panel, Outfit typeface.

![Shelf in the panel](docs/assets/prateleira-1440.png)

![MCP tools: scoped keys and tool catalog](docs/assets/ferramentas-1440.png)

## Stack

Vue 3 + TypeScript (Vite) front end; Hono on Node; official MCP TypeScript SDK (`@modelcontextprotocol/sdk`) over Streamable HTTP (`/mcp`, Bearer key) and stdio (`npm run mcp:stdio`); `node:sqlite` database. MCP surface: 7 tools, 3 resources (`selpa://store`, `selpa://catalog`, `selpa://orders/{code}`) and 2 prompts (`montar_pedido`, `conferir_estoque`).

## Run it

```bash
npm ci
npm run build
PORT=4173 SELPA_DB=data/selpa.db npm start
```

Open `http://localhost:4173`, create account and store, stock the shelf and create an MCP key in **Tools**.

Connect an MCP client over HTTP: point it to `http://localhost:4173/mcp` with header `Authorization: Bearer <key>`. Local stdio client:

```bash
SELPA_DB=data/selpa.db SELPA_MCP_TOKEN=<key> npm run mcp:stdio
```

See `examples/mcp-client.json` for a client snippet.

## Configure

Copy `.env.example` to `.env` in the deployment environment (the app reads process environment variables):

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

Run `npm run build` and `npm start` behind a reverse proxy with HTTPS, set `APP_URL` and `COOKIE_SECURE=true`, keep `data/selpa.db` on a persistent volume and point the payment webhooks to the public URL. No deploy is performed by this repository.

## License

MIT — see `LICENSE`. Portuguese: `README.pt-BR.md` · Español: `README.es.md`.
