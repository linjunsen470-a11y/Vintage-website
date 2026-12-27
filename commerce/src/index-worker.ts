import "reflect-metadata";
import { bootstrapWorker } from "@vendure/core";
import { config } from "./vendure-config";

bootstrapWorker(config)
  .then((worker) => worker.startJobQueue())
  .catch((err) => {
    console.error("Failed to start RealismThrift Vendure Worker:", err);
    process.exit(1);
  });
