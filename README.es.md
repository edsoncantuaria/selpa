# Selpa

Catálogo y pedidos de la tienda, con servidor MCP oficial para que el asistente consulte stock y precio y arme pedidos — solo con confirmación.

![Landing de Selpa](docs/assets/landing-1440.png)

## Qué se puede hacer

- Estante ordenado: productos con foto, SKU, categoría, precio y stock; tienda con foto y logo.
- Claves MCP con alcance (`catalog:read`, `orders:read`, `orders:write`), revocables en cualquier momento, con toda llamada registrada.
- El asistente busca en el estante, prepara el pedido, muestra el resumen y solo lo crea con confirmación (código de confirmación + clave de idempotencia: repetir no duplica).
- El cobro es por Pix, Mercado Pago o Stripe, en 1 a 12 cuotas o una parte ahora y el resto después. Webhooks con firma verificada e idempotentes.
- Interfaz en portugués, inglés y español, impersonal. Cuenta con sesión HttpOnly, contraseña con scrypt, límite de intentos y recuperación por SMTP.
- Identidad visual en azul-lagoa: landing estante con productos de ejemplo dibujados en línea sobre fondo tintado, etiquetas de precio de esquina recortada superpuestas al tablón y CTA primario "Crear tienda" en cian bajo título display; el riel de herramientas MCP cuelga las etiquetas por gancho y agujero y el pedido vacío aparece como etiqueta en blanco (buscar enciende el producto, preparar arma el pedido al lado, confirmar exige un clic y repetir no duplica); riel a la izquierda en el panel y tipografía Outfit.

![Estante en el panel](docs/assets/prateleira-1440.png)

![Herramientas MCP](docs/assets/ferramentas-1440.png)

## Stack

Vue 3 + TypeScript (Vite); Hono en Node; SDK oficial MCP en TypeScript por Streamable HTTP (`/mcp`, clave Bearer) y stdio (`npm run mcp:stdio`); base `node:sqlite`. Superficie MCP: 7 herramientas, 3 recursos y 2 prompts.

## Cómo ejecutarlo

```bash
npm ci
npm run build
PORT=4173 SELPA_DB=data/selpa.db npm start
```

Abrir `http://localhost:4173`, crear cuenta y tienda, ordenar el estante y generar la clave MCP en **Herramientas**.

## Configuración y desarrollo

Variables en `.env.example` (`SMTP_*`, `PIX_KEY`, `STRIPE_*`, `MERCADOPAGO_*`). Desarrollo: `npm run check`, `npm test`, `npm run build`, `npm run test:e2e`, `npm run screenshots` — todo desde un clon limpio, sin secretos ni red externa.

## Licencia

MIT — ver `LICENSE`. English: `README.md` · Português: `README.pt-BR.md`.
