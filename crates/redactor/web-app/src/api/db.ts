import type pg from "pg";
import { SCHEMA } from "./schema";

export async function migrate(pool: pg.Pool): Promise<void> {
  await pool.query(SCHEMA);
}
