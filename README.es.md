# Selpa

Catálogo y pedidos de la tienda, con servidor MCP oficial para que el asistente consulte stock y precio y arme pedidos — nada se crea sin confirmación.

![Landing de Selpa](docs/assets/landing-inicial-1440.png)

## Qué hace

- Catálogo con foto, SKU, categoría, precio y stock; vistas de stock bajo y agotados.
- Claves MCP con alcance (`catalog:read`, `orders:read`, `orders:write`), revocables, y registro de cada llamada.
- El asistente busca en el catálogo, prepara el pedido (`prepare_order`) y solo lo crea tras la confirmación (`confirm_order`, con código y clave de idempotencia — repetir no duplica).
- Los pedidos del panel y del asistente quedan en una sola lista. Cancelar devuelve el stock y cierra los cobros pendientes; lo pagado queda registrado.
- Cobro por Pix (BR Code, solo BRL), Mercado Pago o Stripe, total o parcial, de 1 a 12 cuotas. Mercado Pago y Stripe confirman por webhook firmado; el Pix estático se confirma a mano tras revisar el extracto.
- Recibo por pedido: en pantalla, copia, impresión y correo.
- Exportación de los datos de la tienda (JSON, sin contraseñas ni claves).
- Español, inglés y portugués. Cuenta del dueño con sesión HttpOnly, contraseña con scrypt, límite de intentos y recuperación por correo.

![Catálogo](docs/assets/sistema-1440.png)

![Pedidos](docs/assets/pedidos-1440.png)

Las capturas usan datos de ejemplo.

## Qué no es

Un dueño y una tienda por cuenta: sin roles de equipo, envíos, facturas fiscales ni tienda pública. Un pedido no se edita después de creado.

## Cómo ejecutar

Requiere Node ≥ 22.5.

```bash
npm ci
npm run build
PORT=4173 SELPA_DB=data/selpa.db npm start
```

MCP por HTTP en `/mcp` con `Authorization: Bearer <clave>`, o por stdio con `SELPA_DB=data/selpa.db SELPA_MCP_TOKEN=<clave> npm run mcp:stdio`.

## Configuración

Variables de entorno del proceso (nombres en `.env.example`): `APP_URL`, `COOKIE_SECURE`, `SMTP_*`, `PIX_KEY`, `PIX_CITY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`. Sin la variable del proveedor, la acción falla con un mensaje visible.

## Desarrollo y despliegue

`npm run check`, `npm test`, `npm run build`, `npm run test:e2e`, `npm run screenshots`. En producción: proxy HTTPS, `APP_URL` pública, `SELPA_DB` en volumen persistente con copia de seguridad. Este repositorio no despliega nada.

## Licencia

MIT — ver `LICENSE`. [English](README.md) · [Português](README.pt-BR.md)
