
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

async function getDashboard(req, res, next) {
  try {
    // Get the logged-in user's assigned branch.
    const userResult = await pool.query(
      `SELECT branch_id
       FROM users
       WHERE id = $1 AND is_active = TRUE`,
      [req.user.sub]
    );

    if (!userResult.rows.length) {
      throw new HttpError(401, 'User account not found or inactive.');
    }

    const branchId = userResult.rows[0].branch_id;

    if (!branchId) {
      throw new HttpError(400, 'Your account has no assigned branch.');
    }

    // Run dashboard queries concurrently.
    const [
      salesResult,
      profitResult,
      expenseResult,
      inventoryResult,
      lowStockResult,
      recentSalesResult,
      topProductsResult,
      paymentResult,
      weeklySalesResult,
      purchaseResult
    ] = await Promise.all([

      // 1. Today's and monthly sales.
      pool.query(
        `SELECT
           COALESCE(
             SUM(total_amount) FILTER (
               WHERE created_at >= CURRENT_DATE
             ), 0
           )::numeric(14,2) AS today_sales,

           COALESCE(
             SUM(total_amount) FILTER (
               WHERE created_at >= DATE_TRUNC('month', CURRENT_DATE)
             ), 0
           )::numeric(14,2) AS monthly_sales,

           COUNT(*) FILTER (
             WHERE created_at >= CURRENT_DATE
           )::int AS today_transactions,

           COUNT(*) FILTER (
             WHERE created_at >= DATE_TRUNC('month', CURRENT_DATE)
           )::int AS monthly_transactions

         FROM sales
         WHERE branch_id = $1
           AND status = 'completed'`,
        [branchId]
      ),

      // 2. Gross profit for this month.
      pool.query(
        `SELECT
           COALESCE(
             SUM(si.line_total - (si.quantity * si.unit_cost)),
             0
           )::numeric(14,2) AS monthly_gross_profit

         FROM sale_items si
         JOIN sales s ON s.id = si.sale_id

         WHERE s.branch_id = $1
           AND s.status = 'completed'
           AND s.created_at >= DATE_TRUNC('month', CURRENT_DATE)`,
        [branchId]
      ),

      // 3. Expenses for this month.
      pool.query(
        `SELECT
           COALESCE(SUM(amount), 0)::numeric(14,2) AS monthly_expenses,
           COUNT(*)::int AS monthly_expense_count

         FROM expenses
         WHERE branch_id = $1
           AND expense_date >= DATE_TRUNC('month', CURRENT_DATE)::date`,
        [branchId]
      ),

      // 4. Inventory valuation and product count.
      pool.query(
        `SELECT
           COUNT(DISTINCT p.id)::int AS total_products,
           COALESCE(
             SUM(sb.quantity * p.cost_price),
             0
           )::numeric(14,2) AS inventory_cost_value,
           COALESCE(
             SUM(sb.quantity * p.selling_price),
             0
           )::numeric(14,2) AS inventory_retail_value

         FROM stock_balances sb
         JOIN products p ON p.id = sb.product_id

         WHERE sb.branch_id = $1
           AND p.is_active = TRUE`,
        [branchId]
      ),

      // 5. Low-stock products.
      pool.query(
        `SELECT
           COUNT(*)::int AS low_stock_count

         FROM stock_balances sb
         JOIN products p ON p.id = sb.product_id

         WHERE sb.branch_id = $1
           AND p.is_active = TRUE
           AND sb.quantity <= p.reorder_level`,
        [branchId]
      ),

      // 6. Recent sales.
      pool.query(
        `SELECT
           s.id,
           s.receipt_no,
           s.total_amount,
           s.created_at,
           c.full_name AS customer_name,
           u.full_name AS cashier_name

         FROM sales s

         LEFT JOIN customers c ON c.id = s.customer_id
         LEFT JOIN users u ON u.id = s.cashier_id

         WHERE s.branch_id = $1
           AND s.status = 'completed'

         ORDER BY s.created_at DESC
         LIMIT 10`,
        [branchId]
      ),

      // 7. Best-selling products this month.
      pool.query(
        `SELECT
           si.product_id,
           si.product_name,
           SUM(si.quantity)::numeric(14,3) AS quantity_sold,
           SUM(si.line_total)::numeric(14,2) AS sales_amount

         FROM sale_items si
         JOIN sales s ON s.id = si.sale_id

         WHERE s.branch_id = $1
           AND s.status = 'completed'
           AND s.created_at >= DATE_TRUNC('month', CURRENT_DATE)

         GROUP BY si.product_id, si.product_name
         ORDER BY SUM(si.quantity) DESC
         LIMIT 5`,
        [branchId]
      ),

      // 8. Payment method breakdown this month.
      pool.query(
        `SELECT
           pm.name AS payment_method,
           COUNT(pay.id)::int AS transaction_count,
           COALESCE(SUM(pay.amount), 0)::numeric(14,2) AS total_amount

         FROM payments pay
         JOIN sales s ON s.id = pay.sale_id
         JOIN payment_methods pm ON pm.id = pay.payment_method_id

         WHERE s.branch_id = $1
           AND s.status = 'completed'
           AND pay.status = 'successful'
           AND s.created_at >= DATE_TRUNC('month', CURRENT_DATE)

         GROUP BY pm.id, pm.name
         ORDER BY SUM(pay.amount) DESC`,
        [branchId]
      ),

      // 9. Sales for the last seven days.
      pool.query(
        `SELECT
           day::date AS sale_date,
           COALESCE(SUM(s.total_amount), 0)::numeric(14,2) AS total_sales

         FROM GENERATE_SERIES(
           CURRENT_DATE - INTERVAL '6 days',
           CURRENT_DATE,
           INTERVAL '1 day'
         ) AS day

         LEFT JOIN sales s
           ON s.created_at >= day
          AND s.created_at < day + INTERVAL '1 day'
          AND s.branch_id = $1
          AND s.status = 'completed'

         GROUP BY day
         ORDER BY day`,
        [branchId]
      ),

      // 10. Purchase summary.
      pool.query(
        `SELECT
           COUNT(*) FILTER (
             WHERE status = 'draft'
           )::int AS pending_purchases,

           COUNT(*) FILTER (
             WHERE status = 'received'
               AND received_at >= DATE_TRUNC('month', CURRENT_DATE)
           )::int AS received_this_month

         FROM purchases
         WHERE branch_id = $1`,
        [branchId]
      )
    ]);

    return res.json({
      success: true,

      summary: {
        ...salesResult.rows[0],
        ...profitResult.rows[0],
        ...expenseResult.rows[0],
        ...inventoryResult.rows[0],
        ...lowStockResult.rows[0],
        ...purchaseResult.rows[0]
      },

      recentSales: recentSalesResult.rows,
      topProducts: topProductsResult.rows,
      paymentBreakdown: paymentResult.rows,
      weeklySales: weeklySalesResult.rows
    });

  } catch (error) {
    next(error);
  }
}

module.exports = {
  getDashboard
};
