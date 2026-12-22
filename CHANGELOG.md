# Changelog

## Não publicada

### Renovação da interface

- Identidade nova: papel pedra, grafite e musgo escuro; Red Hat Display/Text/Mono embutidas; ícone do produto sobre base Lucide.
- Barra superior em duas faixas com subnavegação por área, busca global e barra inferior no celular.
- Landing nova com uma única prova interativa do fluxo de pedido, nos três idiomas.
- Controles próprios (checkbox, número, seletor, menus, diálogos com foco preso e Esc no topo).

### Funcionalidade

- Recibo por pedido na tela, com cópia, impressão e e-mail; envio ao dono quando o pagamento é confirmado.
- Confirmação manual de Pix e cancelamento de cobrança pendente.
- Exportação dos dados da loja em JSON.
- Situação das integrações em Ajustes.
- Mensagens do servidor em português, inglês e espanhol.

### Correções

- Reabrir pedido cancelado volta a reservar o estoque (cancelar de novo devolvia em dobro).
- Cancelar pedido pede confirmação e encerra cobranças pendentes; pedido cancelado não aceita nova cobrança.
- Pix é recusado em loja com moeda diferente de BRL; preços no MCP saem na moeda da loja.
- Categoria de outra loja é recusada no produto.
- Valor digitado com separador de milhar ("1,250.00") deixa de ser lido como 1,25.
- Cookie de sessão sai Secure quando `APP_URL` é https.

## 1.0.0 — 2026-12-12

- Store catalog and orders panel (Vue 3 + Hono + node:sqlite), trilingual first-person interface.
- Official MCP server over Streamable HTTP and stdio: 7 tools, 3 resources, 2 prompts, scoped revocable keys, audit log, two-step order confirmation with idempotency.
- Pix, Mercado Pago and Stripe charges with 1–12 installments, partial payments and signed webhooks.
