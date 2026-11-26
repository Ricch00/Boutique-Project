
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

async function getBranchId(userId) {
    const result = await pool.query(
        `SELECT branch_id
         FROM users
         WHERE id = $1 AND is_active = TRUE`,
        [userId]
    );

    if (!result.rows.length || !result.rows[0].branch_id) {
        throw new HttpError(403, 'Your account has no assigned branch.');
    }

    return result.rows[0].branch_id;
}

function getDateRange(query) {
    const { startDate, endDate } = query;

    const datePattern = /^\d{4}-\d{2}-\d{2}$/;

    if (!startDate || !endDate ||
        !datePattern.test(startDate) ||
        !datePattern.test(endDate)) {
        throw new HttpError(400, 'Valid startDate and endDate are required.');
    }

    const start = new Date(`${startDate}T00:00:00.000Z`);
    const end = new Date(`${endDate}T00:00:00.000Z`);

    if (Number.isNaN(start.getTime()) ||
        Number.isNaN(end.getTime()) ||
        start.toISOString().slice(0, 10) !== startDate ||
        end.toISOString().slice(0, 10) !== endDate ||
        startDate > endDate) {
        throw new HttpError(400, 'Invalid report date range.');
    }

    return {
        start: startDate,
        end: endDate
    };
}

// Sales summary
async function getSalesReport(req, res, next) {
    try {
        const branchId = await getBranchId(req.user.sub);
        const { start, end } = getDateRange(req.query);

        const result = await pool.query(
            `SELECT
                COUNT(*)::INTEGER AS total_transactions,
                COALESCE(SUM(total_amount), 0) AS total_sales,
                COALESCE(SUM(discount_amount), 0) AS total_discounts,
                COALESCE(AVG(total_amount), 0) AS average_sale
             FROM sales
             WHERE branch_id = $1
               AND status = 'completed'
               AND created_at >= ($2::date::timestamp AT TIME ZONE 'Africa/Accra')
               AND created_at < (($3::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Africa/Accra')`,
            [branchId, start, end]
        );

        res.json({
            success: true,
            period: { startDate: start, endDate: end },
            report: result.rows[0]
        });
    } catch (error) {
        next(error);
    }
}

// Sales grouped by cashier
async function getCashierSalesReport(req, res, next) {
    try {
        const branchId = await getBranchId(req.user.sub);
        const { start, end } = getDateRange(req.query);

        const result = await pool.query(
            `SELECT
                u.id AS cashier_id,
                u.full_name AS cashier_name,
                COUNT(s.id)::INTEGER AS transactions,
                COALESCE(SUM(s.total_amount), 0) AS total_sales
             FROM sales s
             JOIN users u ON u.id = s.cashier_id
             WHERE s.branch_id = $1
               AND s.status = 'completed'
               AND s.created_at >= ($2::date::timestamp AT TIME ZONE 'Africa/Accra')
               AND s.created_at < (($3::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Africa/Accra')
             GROUP BY u.id, u.full_name
             ORDER BY total_sales DESC`,
            [branchId, start, end]
        );

        res.json({
            success: true,
            report: result.rows
        });
    } catch (error) {
        next(error);
    }
}

// Sales grouped by payment method
async function getPaymentMethodsReport(req, res, next) {
    try {
        const branchId = await getBranchId(req.user.sub);
        const { start, end } = getDateRange(req.query);

        const result = await pool.query(
            `SELECT
                pm.name AS payment_method,
                COUNT(DISTINCT s.id)::INTEGER AS transactions,
                COALESCE(SUM(p.amount), 0) AS amount_received
             FROM payments p
             JOIN sales s ON s.id = p.sale_id
             JOIN payment_methods pm ON pm.id = p.payment_method_id
             WHERE s.branch_id = $1
               AND s.status = 'completed'
               AND p.status = 'successful'
               AND s.created_at >= ($2::date::timestamp AT TIME ZONE 'Africa/Accra')
               AND s.created_at < (($3::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Africa/Accra')
             GROUP BY pm.id, pm.name
             ORDER BY amount_received DESC`,
            [branchId, start, end]
        );

        res.json({
            success: true,
            report: result.rows
        });
    } catch (error) {
        next(error);
    }
}

// Best-selling products
async function getProductSalesReport(req, res, next) {
    try {
        const branchId = await getBranchId(req.user.sub);
        const { start, end } = getDateRange(req.query);

        const result = await pool.query(
            `SELECT
                si.product_id,
                si.product_name,
                si.sku,
                SUM(si.quantity) AS quantity_sold,
                SUM(si.line_total) AS sales_value,
                SUM(si.unit_cost * si.quantity) AS cost_value,
                SUM(
                  si.line_total
                  - CASE WHEN s.subtotal > 0
                      THEN s.discount_amount * si.line_total / s.subtotal
                      ELSE 0
                    END
                  - (si.unit_cost * si.quantity)
                ) AS gross_profit
             FROM sale_items si
             JOIN sales s ON s.id = si.sale_id
             WHERE s.branch_id = $1
               AND s.status = 'completed'
               AND s.created_at >= ($2::date::timestamp AT TIME ZONE 'Africa/Accra')
               AND s.created_at < (($3::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Africa/Accra')
             GROUP BY si.product_id, si.product_name, si.sku
             ORDER BY quantity_sold DESC`,
            [branchId, start, end]
        );

        res.json({
            success: true,
            report: result.rows
        });
    } catch (error) {
        next(error);
    }
}

// Inventory status
async function getInventoryReport(req, res, next) {
    try {
        const branchId = await getBranchId(req.user.sub);

        const result = await pool.query(
            `SELECT
                p.id AS product_id,
                p.name AS product_name,
                p.sku,
                c.name AS category,
                sb.quantity AS stock_quantity,
                p.reorder_level,
                p.cost_price,
                p.selling_price,
                (sb.quantity * p.cost_price) AS stock_cost_value,
                (sb.quantity * p.selling_price) AS potential_sales_value,
                CASE
                  WHEN sb.quantity <= 0 THEN 'Out of stock'
                  WHEN sb.quantity <= p.reorder_level THEN 'Low stock'
                  ELSE 'In stock'
                END AS stock_status
             FROM stock_balances sb
             JOIN products p ON p.id = sb.product_id
             LEFT JOIN categories c ON c.id = p.category_id
             WHERE sb.branch_id = $1
             ORDER BY p.name`,
            [branchId]
        );

        res.json({
            success: true,
            report: result.rows
        });
    } catch (error) {
        next(error);
    }
}

// Expenses report
async function getExpensesReport(req, res, next) {
    try {
        const branchId = await getBranchId(req.user.sub);
        const { start, end } = getDateRange(req.query);

        const result = await pool.query(
            `SELECT
                category,
                COUNT(*)::INTEGER AS expense_count,
                SUM(amount) AS total_amount
             FROM expenses
             WHERE branch_id = $1
               AND expense_date >= $2::date
               AND expense_date < ($3::date + INTERVAL '1 day')
             GROUP BY category
             ORDER BY total_amount DESC`,
            [branchId, start, end]
        );

        res.json({
            success: true,
            report: result.rows
        });
    } catch (error) {
        next(error);
    }
}

async function getSalesTrendReport(req, res, next) {
      try {
          const branchId = await getBranchId(req.user.sub);
          const { start, end } = getDateRange(req.query);
          const result = await pool.query(
              `SELECT
                  (s.created_at AT TIME ZONE 'Africa/Accra')::date AS sales_date,
                  COUNT(*)::INTEGER AS transactions,
                  COALESCE(SUM(s.total_amount), 0) AS total_sales
               FROM sales s
               WHERE s.branch_id = $1
                 AND s.status = 'completed'
                 AND s.created_at >= ($2::date::timestamp AT TIME ZONE 'Africa/Accra')
                 AND s.created_at < (($3::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Africa/Accra')
               GROUP BY (s.created_at AT TIME ZONE 'Africa/Accra')::date
               ORDER BY sales_date`,
              [branchId, start, end]
          );
          res.json({ success: true, report: result.rows });
      } catch (error) {
          next(error);
      }
}

async function getProfitLossReport(req, res, next) {
      try {
          const branchId = await getBranchId(req.user.sub);
          const { start, end } = getDateRange(req.query);
          const result = await pool.query(
              `WITH sales_totals AS (
                 SELECT
                   COALESCE(SUM(s.subtotal), 0) AS gross_sales,
                   COALESCE(SUM(s.discount_amount), 0) AS discounts,
                   COALESCE(SUM(s.tax_amount), 0) AS sales_tax,
                   COALESCE(SUM(s.total_amount - s.tax_amount), 0) AS sales_after_discounts,
                   COUNT(*)::INTEGER AS transactions
                 FROM sales s
                 WHERE s.branch_id = $1
                   AND s.status = 'completed'
                   AND s.created_at >= ($2::date::timestamp AT TIME ZONE 'Africa/Accra')
                   AND s.created_at < (($3::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Africa/Accra')
               ),
               cost_of_goods AS (
                 SELECT COALESCE(SUM(si.quantity * si.unit_cost), 0) AS amount
                 FROM sale_items si
                 JOIN sales s ON s.id = si.sale_id
                 WHERE s.branch_id = $1
                   AND s.status = 'completed'
                   AND s.created_at >= ($2::date::timestamp AT TIME ZONE 'Africa/Accra')
                   AND s.created_at < (($3::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Africa/Accra')
               ),
               returned_cost AS (
                 SELECT COALESCE(SUM(sri.quantity * sri.unit_cost), 0) AS amount
                 FROM sales_return_items sri
                 JOIN sales_returns sr ON sr.id = sri.return_id
                 WHERE sr.branch_id = $1
                   AND sr.status = 'completed'
                   AND sri.restock = TRUE
                   AND sr.created_at >= ($2::date::timestamp AT TIME ZONE 'Africa/Accra')
                   AND sr.created_at < (($3::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Africa/Accra')
               ),
               refunds_total AS (
                 SELECT COALESCE(SUM(r.amount), 0) AS amount
                 FROM refunds r
                 JOIN sales_returns sr ON sr.id = r.return_id
                 WHERE sr.branch_id = $1
                   AND sr.status = 'completed'
                   AND r.status = 'completed'
                   AND COALESCE(r.processed_at, r.created_at) >= ($2::date::timestamp AT TIME ZONE 'Africa/Accra')
                   AND COALESCE(r.processed_at, r.created_at) < (($3::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Africa/Accra')
               ),
               expenses_total AS (
                 SELECT COALESCE(SUM(e.amount), 0) AS amount
                 FROM expenses e
                 WHERE e.branch_id = $1
                   AND e.expense_date >= $2::date
                   AND e.expense_date < ($3::date + INTERVAL '1 day')
               )
               SELECT
                 sales_totals.gross_sales,
                 sales_totals.discounts,
                 sales_totals.sales_tax,
                 sales_totals.transactions,
                 sales_totals.sales_after_discounts
                   - refunds_total.amount AS net_sales,
                 cost_of_goods.amount AS cost_of_goods_sold,
                 returned_cost.amount AS returned_inventory_cost,
                 cost_of_goods.amount - returned_cost.amount AS adjusted_cost_of_goods,
                 refunds_total.amount AS refunds,
                 sales_totals.sales_after_discounts
                   - refunds_total.amount
                   - cost_of_goods.amount
                   + returned_cost.amount AS gross_profit,
                 expenses_total.amount AS operating_expenses,
                 sales_totals.sales_after_discounts
                   - refunds_total.amount
                   - cost_of_goods.amount
                   + returned_cost.amount
                   - expenses_total.amount AS net_profit
               FROM sales_totals
               CROSS JOIN cost_of_goods
               CROSS JOIN returned_cost
               CROSS JOIN refunds_total
               CROSS JOIN expenses_total`,
              [branchId, start, end]
          );

          res.json({
              success: true,
              period: { startDate: start, endDate: end },
              report: result.rows[0]
          });
      } catch (error) {
          next(error);
      }
}

module.exports = {
    getSalesReport,
    getCashierSalesReport,
    getPaymentMethodsReport,
    getProductSalesReport,
    getInventoryReport,
    getExpensesReport,
    getSalesTrendReport,
    getProfitLossReport,
    getDateRange
};
