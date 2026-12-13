# Decisions

- **Two-step order confirmation.** `prepare_order` never creates anything; it returns a 15-minute confirmation code bound to the store and key. `confirm_order` consumes it once and requires an idempotency key, so an assistant retry returns the same order instead of duplicating it.
- **Stateless Streamable HTTP.** Each `/mcp` request builds a fresh MCP server for the authenticated key, which keeps scope checks and audit attribution exact per call. The same server factory backs the stdio transport.
- **Keys hashed at rest.** Only the SHA-256 of an MCP key is stored; the plain key is shown once in the panel.
- **Pix without a gateway.** The BR Code payload is generated locally from `PIX_KEY`; confirmation of Pix payment stays manual through the order balance until a PSP webhook is configured.
- **node:sqlite.** One file database keeps the store portable; stock changes and order creation share a transaction.
