import "reflect-metadata";
import { runMigrations } from "@vendure/core";
import { config } from "./vendure-config";

async function main() {
  const executed = await runMigrations({
    ...config,
    dbConnectionOptions: {
      ...config.dbConnectionOptions,
      synchronize: false,
    },
  });
  console.log(
    `[migrate] Applied ${executed.length} migration(s)${
      executed.length > 0 ? `: ${executed.join(", ")}` : " (schema up to date)"
    }.`
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("[migrate] Migration failed:", err);
    process.exit(1);
  });
