
const { pool } = require('../config/database');

async function getBranches(req, res) {
  try {
    if (req.user.role === 'inventory') {
      if (!req.user.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Your account is not assigned to a branch.'
        });
      }

      const result = await pool.query(
        `SELECT id, name, code, address, is_active
         FROM branches
         WHERE is_active = TRUE AND id = $1
         ORDER BY name ASC`,
        [req.user.branchId]
      );

      return res.json({
        success: true,
        branches: result.rows
      });
    }

    const result = await pool.query(
      `SELECT id, name, code, address, is_active
       FROM branches
       WHERE is_active = TRUE
       ORDER BY name ASC`
    );

    return res.json({
      success: true,
      branches: result.rows
    });
  } catch (error) {
    console.error('Get branches error:', error);

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve branches.'
    });
  }
}

module.exports = { getBranches };
