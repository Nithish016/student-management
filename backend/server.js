import app from './src/app.js';
import { connectDB, disconnectDB } from './src/config/db.js';
import { env } from './src/config/env.js';
import { ensureDatabaseSeeded } from './src/utils/seed.js';

let server;
let isShuttingDown = false;

const gracefulShutdown = async (signal, exitCode = 0) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`\nReceived ${signal}. Shutting down EduManage server gracefully...`);

  try {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
      console.log('HTTP server closed.');
    }
    await disconnectDB();
    process.exit(exitCode);
  } catch (err) {
    console.error('Error during graceful shutdown:', err.message);
    process.exit(1);
  }
};

process.on('SIGINT', () => gracefulShutdown('SIGINT', 0));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM', 0));
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason);
  gracefulShutdown('unhandledRejection', 1);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err);
  gracefulShutdown('uncaughtException', 1);
});

const startServer = async () => {
  try {
    await connectDB();
    await ensureDatabaseSeeded();
  } catch (error) {
    console.error(`MongoDB Connection Error: ${error.message}`);
    if (env.nodeEnv === 'production') {
      process.exit(1);
    }
    console.warn(
      'Starting HTTP server in degraded mode (database disconnected). Verify DATABASE_URL in backend/.env.'
    );
  }

  server = app.listen(env.port, () => {
    console.log(`EduManage Server running in ${env.nodeEnv} mode on port ${env.port}`);
  });
};

startServer();
