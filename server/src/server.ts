import { createServer } from 'node:http';
import { createApp } from './app';
import { config } from './config/env';
import { migrate } from './db/migrate';
import { attachRealtime } from './realtime';

async function main() {
  await migrate();
  const app = createApp();
  const server = createServer(app);
  attachRealtime(server);
  server.listen(config.port, () => {
    console.log(`API listening on http://localhost:${config.port}/api/v1`);
  });
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
