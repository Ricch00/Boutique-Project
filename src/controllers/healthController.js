const { checkDatabase } = require('../config/database');

async function health(req, res, next) {
  try {
    const database = await checkDatabase();
    res.json({
      success: true,
      application: 'BoutiquePro API',
      status: 'healthy',
      database: 'connected',
      databaseName: database.database,
      serverTime: database.server_time
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { health };
