import { createApp } from './src/app.js';
import { loadConfig } from './src/config.js';

const config = loadConfig();
const server = createApp({ config }).listen(config.port, () => {
  console.log(`Saans is listening on port ${config.port}`);
});

process.on('SIGTERM', () => server.close(() => process.exit(0)));
