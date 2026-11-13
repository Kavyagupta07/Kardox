import { createApp } from "./app.js";
import { config } from "./config.js";
import { Store } from "./store/store.js";
import { ensureDemoUser, DEMO_EMAIL, DEMO_PASSWORD } from "./services/seed.js";
import { scheduleRetention } from "./services/retention.js";

async function main(): Promise<void> {
  const store = new Store(config.dataFile);

  if (!config.isProduction && store.read().users.length === 0) {
    await ensureDemoUser(store);
    console.log(`Seeded demo account: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  }

  scheduleRetention(store);
  const app = createApp(store);
  app.listen(config.port, () => {
    console.log(`API listening on http://localhost:${config.port}/api/v1`);
  });
}

void main();
