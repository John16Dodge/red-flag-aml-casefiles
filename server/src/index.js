import { env } from './config/env.js';
import { createApp } from './app.js';

const { app, store } = createApp();

app.listen(env.port, () => {
  console.log(`AML Casefiles API listening on http://localhost:${env.port} (storage: ${store.mode})`);
});
