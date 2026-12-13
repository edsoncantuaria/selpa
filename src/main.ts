import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { Db } from "./db.js";
import { createHttpServer } from "./app.js";
import { smtpMailer } from "./mail.js";
import { paymentEnvFromProcess } from "./payments.js";

const port = Number(process.env.PORT ?? 4173);
const dbPath = process.env.SELPA_DB ?? join(process.cwd(), "data", "selpa.db");
const staticDir = join(dirname(fileURLToPath(import.meta.url)), "..", "dist-web");

const server = createHttpServer({
  db: new Db(dbPath), mailer: smtpMailer(),
  paymentEnv: paymentEnvFromProcess(), fetchFn: fetch, staticDir,
});
server.listen(port, () => {
  process.stdout.write(`Selpa no ar em http://localhost:${port} (painel, API e MCP em /mcp)\n`);
});
