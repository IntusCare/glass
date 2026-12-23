import pg from "pg";
import { createRedactApi } from "../api/app";
import { loadConfig, type RedactConfig } from "./config";
import { createDetect } from "./detect";
import { createIdentify } from "./identify";

type Server = {
  config: RedactConfig;
  api: ReturnType<typeof createRedactApi>;
};

let server: Server | undefined;

/** The one Redact API of this process, built from the environment on first use. */
export function redactServer(): Server {
  if (!server) {
    const config = loadConfig(process.env);
    const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 5 });
    // An idle connection dropped by Postgres must not take the process down.
    pool.on("error", (error) => console.error("postgres pool:", error.message));
    server = {
      config,
      api: createRedactApi({
        pool,
        encryptionKey: config.encryptionKey,
        baseUrl: config.baseUrl,
        formerBaseUrls: config.formerBaseUrls,
        identify: createIdentify(config),
        detect: createDetect(config),
      }),
    };
  }
  return server;
}
