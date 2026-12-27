import "reflect-metadata";
import { bootstrap, runMigrations } from "@vendure/core";
import { config } from "./vendure-config";

runMigrations(config)
  .then(() => bootstrap(config))
  .catch((err) => {
    console.error("Failed to start RealismThrift Vendure API:", err);
    process.exit(1);
  });
