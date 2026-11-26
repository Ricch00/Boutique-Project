
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

// GET /api/receipts/:saleId
async function getReceipt(req, res, next) {
  try {
    const userId = req.user.sub;
    const saleId = req.params.saleId;

    if (!/^[0-9a-f-]{36}$/i.test(saleId)) {
      throw new HttpError(400, 'Invalid sale ID.');
    }

    // Get the authenticated user's branch.
    const userResult = await pool.query(
      `SELECT branch_id
       FROM users
       WHERE id = $1 AND is_active = TRUE`,
      [userId]
    );

    if (!userResult.rowCount || !userResult.rows[0].branch_id) {
      throw new HttpError(403, 'Your account is not assigned to a branch.');
    }

    const branchId = userResult.rows[0].branch_id;
    const cashierOnly = req.user.role === 'cashier';

    // Retrieve the sale and associated business information.
    const saleResult = await pool.query(
      `SELECT
         s.*,
         u.full_name AS cashier_name,
         c.full_name AS customer_name,
         c.phone AS customer_phone
       FROM sales s
       JOIN users u ON u.id = s.cashier_id
       LEFT JOIN customers c ON c.id = s.customer_id
       WHERE s.id = $1
         AND s.branch_id = $2
         AND (NOT $3::boolean OR s.cashier_id = $4)`,
      [saleId, branchId, cashierOnly, userId]
    );

    if (!saleResult.rowCount) {
      throw new HttpError(404, 'Sale not found.');
    }

    const [itemsResult, paymentsResult, settingsResult] =
      await Promise.all([
        pool.query(
          `SELECT
             product_name,
             sku,
             quantity,
             unit_price,
             discount_amount,
             line_total
           FROM sale_items
           WHERE sale_id = $1
           ORDER BY product_name`,
          [saleId]
        ),

        pool.query(
          `SELECT
             pm.name AS payment_method,
             p.amount,
             p.status,
             p.provider_reference,
             p.paid_at
           FROM payments p
           JOIN payment_methods pm
             ON pm.id = p.payment_method_id
           WHERE p.sale_id = $1
           ORDER BY p.created_at`,
          [saleId]
        ),

        pool.query(
          `SELECT setting_key, setting_value
           FROM system_settings`
        ),
      ]);

    const settings = {};

    for (const row of settingsResult.rows) {
      settings[row.setting_key] = row.setting_value;
    }

    const sale = saleResult.rows[0];

    const receipt = {
      business: {
        name: settings.boutique_name || 'BoutiquePro',
        phone: settings.boutique_phone || '',
        email: settings.boutique_email || '',
        address: settings.boutique_address || '',
        header: settings.receipt_header || '',
        footer:
          settings.receipt_footer ||
          'Thank you for shopping with us!',
        paperSize: settings.receipt_paper_size || '80mm',
        timezone: settings.business_timezone || 'Africa/Accra',
      },

      sale: {
        id: sale.id,
        receiptNo: sale.receipt_no,
        status: sale.status,
        date: sale.created_at,
        cashier: sale.cashier_name,
        customer: sale.customer_name || 'Walk-in Customer',
        customerPhone: sale.customer_phone || '',
        currency: sale.currency || 'GHS',
        subtotal: sale.subtotal,
        discount: sale.discount_amount,
        tax: sale.tax_amount,
        total: sale.total_amount,
        cashReceived: sale.cash_received ?? sale.total_amount,
      },

      items: itemsResult.rows,

      payments: paymentsResult.rows,
    };

    return res.json({
      success: true,
      receipt,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getReceipt,
};
