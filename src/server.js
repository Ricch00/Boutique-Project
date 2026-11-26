const app = require('./app');
const env = require('./config/env');
const { pool, checkDatabase } = require('./config/database');

async function start() {
  try {
    const info = await checkDatabase();
    console.log(`Connected to PostgreSQL database: ${info.database}`);

    const server = app.listen(env.PORT, env.HOST, () => {
      console.log(`BoutiquePro API listening at http://${env.HOST}:${env.PORT}`);
    });

    const shutdown = (signal) => {
      console.log(`${signal} received. Shutting down gracefully...`);
      server.close(async () => {
        await pool.end();
        process.exit(0);
      });
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('Could not start BoutiquePro API:', error.message);
    process.exit(1);
  }
}

start();
