require('dotenv').config();
const http = require('http');
const { connectDB, disconnectDB } = require('./config/db');
const { createApp } = require('./app');
const { initSocket } = require('./sockets/socketHandler');
const { seedIfEmpty } = require('./utils/seed');

const PORT = process.env.PORT || 5001;

async function startServer() {
  await connectDB();
  if (process.env.SEED_DEMO_DATA === 'true') {
    await seedIfEmpty();
  }

  const app = createApp();
  const server = http.createServer(app);
  initSocket(server);

  server.listen(PORT, () => {
    console.log(`[Server] TaskFlow backend listening on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    console.log('\n[Server] Shutting down gracefully...');
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('[Server] Failed to start:', err);
  process.exit(1);
});
