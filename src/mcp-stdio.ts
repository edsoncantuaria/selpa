import { join } from "node:path";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Db } from "./db.js";
import { authenticateKey } from "./domain.js";
import { createMcpServer } from "./mcp.js";

// Transporte stdio para clientes MCP locais.
// A chave vem de SELPA_MCP_TOKEN e o banco de SELPA_DB: os mesmos escopos e a
// mesma auditoria do transporte HTTP valem aqui.
const dbPath = process.env.SELPA_DB ?? join(process.cwd(), "data", "selpa.db");
const db = new Db(dbPath);
const found = authenticateKey(db, process.env.SELPA_MCP_TOKEN ?? "");
if (!found) {
  process.stderr.write("Selpa MCP: SELPA_MCP_TOKEN inválida ou revogada. Gere uma chave no painel.\n");
  process.exit(1);
}
const server = createMcpServer(db, found.store, found.key);
await server.connect(new StdioServerTransport());
