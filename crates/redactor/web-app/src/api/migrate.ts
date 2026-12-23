#!/usr/bin/env bun
import pg from "pg";
import { migrate } from "./db";

if (import.meta.main) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const pool = new pg.Pool({ connectionString });
  await migrate(pool);
  await pool.end();
  console.log("Schema is up to date.");
}
