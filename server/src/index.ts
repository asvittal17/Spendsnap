import { createApp } from "./app.js";
import { config } from "./config.js";
import { migrate } from "./db/pool.js";
import { seedIfEmpty } from "./db/seed.js";

async function main() {
  await migrate();
  await seedIfEmpty();
  createApp().listen(config.port, () => {
    console.log(`SpendSnap running on port ${config.port}`);
  });
}

main().catch((err) => {
  console.error("Failed to start:", err instanceof Error ? err.message : err);
  process.exit(1);
});
