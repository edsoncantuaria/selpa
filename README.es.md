# Selpa

El catálogo y los pedidos de mi tienda, con un servidor MCP oficial para que el asistente que ya uso consulte stock y precio y arme pedidos — solo con mi confirmación.

![Landing de Selpa: campo azul laguna profundo con etiquetas de estante](docs/assets/landing-1440.png)

## Qué hago con ella

- Ordeno mi estante: productos con foto, SKU, categoría, precio y stock; mi tienda con foto y logo.
- Genero claves MCP con alcance (`catalog:read`, `orders:read`, `orders:write`), las revoco cuando quiero y toda llamada queda registrada.
- Mi asistente busca en el estante, prepara el pedido, me muestra el resumen y solo lo crea con mi sí (código de confirmación + clave de idempotencia: repetir no duplica).
- Cobro por Pix, Mercado Pago o Stripe, en 1 a 12 cuotas o una parte ahora y el resto después. Webhooks con firma verificada e idempotentes.
- Interfaz en portugués, inglés y español, en primera persona. Cuenta con sesión HttpOnly, contraseña con scrypt, límite de intentos y recuperación por SMTP.

![Mi estante en el panel](docs/assets/prateleira-1440.png)

![Mi riel de herramientas MCP](docs/assets/ferramentas-1440.png)

## Stack

Vue 3 + TypeScript (Vite); Hono en Node; SDK oficial MCP en TypeScript por Streamable HTTP (`/mcp`, clave Bearer) y stdio (`npm run mcp:stdio`); base `node:sqlite`. Superficie MCP: 7 herramientas, 3 recursos y 2 prompts.

## Cómo lo corro

```bash
npm ci
npm run build
PORT=4173 SELPA_DB=data/selpa.db npm start
```

Abro `http://localhost:4173`, creo mi cuenta y mi tienda, ordeno el estante y genero la clave MCP en **Herramientas**.

## Configuración y desarrollo

Variables en `.env.example` (`SMTP_*`, `PIX_KEY`, `STRIPE_*`, `MERCADOPAGO_*`). Desarrollo: `npm run check`, `npm test`, `npm run build`, `npm run test:e2e`, `npm run screenshots` — todo desde un clon limpio, sin secretos ni red externa.

## Licencia

MIT — ver `LICENSE`. English: `README.md` · Português: `README.pt-BR.md`.
