
const { z } = require('zod');
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

// Validation rules
const expenseSchema = z.object({
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().max(2000).nullable().optional(),
  amount: z.coerce.number().positive().max(999999999999.99),
  expenseDate: z.string().regex(
    /^\d{4}-\d{2}-\d{2}$/,
    'Expense date must use YYYY-MM-DD format.'
  ).optional()
});

const updateExpenseSchema = expenseSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  'Provide at least one field to update.'
);

// Get the branch assigned to the logged-in user
async function getUserBranch(userId) {
  const result = await pool.query(
    `SELECT branch_id
     FROM users
     WHERE id = $1 AND is_active = TRUE`,
    [userId]
  );

  if (!result.rows.length) {
    throw new HttpError(401, 'User account was not found or is inactive.');
  }

  if (!result.rows[0].branch_id) {
    throw new HttpError(400, 'Your user account has no assigned branch.');
  }

  return result.rows[0].branch_id;
}

// GET /api/expenses
async function getExpenses(req, res, next) {
  try {
    const branchId = await getUserBranch(req.user.sub);

    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 20)
    );
    const offset = (page - 1) * limit;

    const search = String(req.query.search || '').trim();
    const category = String(req.query.category || '').trim();
    const dateFrom = String(req.query.dateFrom || '').trim();
    const dateTo = String(req.query.dateTo || '').trim();

    const conditions = ['branch_id = $1'];
    const values = [branchId];

    if (search) {
      values.push(`%${search}%`);
      conditions.push(
        `(category ILIKE $${values.length} OR description ILIKE $${values.length})`
      );
    }

    if (category) {
      values.push(category);
      conditions.push(`category = $${values.length}`);
    }

    if (dateFrom) {
      values.push(dateFrom);
      conditions.push(`expense_date >= $${values.length}::date`);
    }

    if (dateTo) {
      values.push(dateTo);
      conditions.push(`expense_date <= $${values.length}::date`);
    }

    const whereClause = conditions.join(' AND ');

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM expenses
       WHERE ${whereClause}`,
      values
    );

    const total = countResult.rows[0].total;

    const expensesResult = await pool.query(
      `SELECT
         e.id,
         e.branch_id,
         e.recorded_by,
         e.category,
         e.description,
         e.amount,
         e.expense_date,
         e.created_at,
         u.full_name AS recorded_by_name
       FROM expenses e
       LEFT JOIN users u ON u.id = e.recorded_by
       WHERE ${whereClause.replaceAll('branch_id', 'e.branch_id')
         .replaceAll('category =', 'e.category =')
         .replaceAll('expense_date', 'e.expense_date')
         .replaceAll('description ILIKE', 'e.description ILIKE')}
       ORDER BY e.expense_date DESC, e.created_at DESC
       LIMIT $${values.length + 1}
       OFFSET $${values.length + 2}`,
      [...values, limit, offset]
    );

    return res.json({
      success: true,
      expenses: expensesResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/expenses/:id
async function getExpenseById(req, res, next) {
  try {
    const branchId = await getUserBranch(req.user.sub);

    const result = await pool.query(
      `SELECT
         e.*,
         u.full_name AS recorded_by_name
       FROM expenses e
       LEFT JOIN users u ON u.id = e.recorded_by
       WHERE e.id = $1 AND e.branch_id = $2`,
      [req.params.id, branchId]
    );

    if (!result.rows.length) {
      throw new HttpError(404, 'Expense record not found.');
    }

    return res.json({
      success: true,
      expense: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/expenses
async function createExpense(req, res, next) {
  try {
    const validation = expenseSchema.safeParse(req.body);

    if (!validation.success) {
      throw new HttpError(
        400,
        validation.error.issues[0].message
      );
    }

    const branchId = await getUserBranch(req.user.sub);
    const data = validation.data;

    const result = await pool.query(
      `INSERT INTO expenses (
         branch_id,
         recorded_by,
         category,
         description,
         amount,
         expense_date
       )
       VALUES ($1, $2, $3, $4, $5, COALESCE($6::date, CURRENT_DATE))
       RETURNING *`,
      [
        branchId,
        req.user.sub,
        data.category,
        data.description || null,
        data.amount.toFixed(2),
        data.expenseDate || null
      ]
    );

    return res.status(201).json({
      success: true,
      message: 'Expense recorded successfully.',
      expense: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

// PUT /api/expenses/:id
async function updateExpense(req, res, next) {
  try {
    const validation = updateExpenseSchema.safeParse(req.body);

    if (!validation.success) {
      throw new HttpError(
        400,
        validation.error.issues[0].message
      );
    }

    const branchId = await getUserBranch(req.user.sub);
    const data = validation.data;

    const result = await pool.query(
      `UPDATE expenses
       SET
         category = COALESCE($3, category),
         description = CASE
           WHEN $4::boolean THEN $5
           ELSE description
         END,
         amount = COALESCE($6, amount),
         expense_date = COALESCE($7::date, expense_date)
       WHERE id = $1 AND branch_id = $2
       RETURNING *`,
      [
        req.params.id,
        branchId,
        data.category ?? null,
        Object.prototype.hasOwnProperty.call(data, 'description'),
        data.description ?? null,
        data.amount !== undefined ? data.amount.toFixed(2) : null,
        data.expenseDate ?? null
      ]
    );

    if (!result.rows.length) {
      throw new HttpError(404, 'Expense record not found.');
    }

    return res.json({
      success: true,
      message: 'Expense updated successfully.',
      expense: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

// DELETE /api/expenses/:id
async function deleteExpense(req, res, next) {
  try {
    const branchId = await getUserBranch(req.user.sub);

    const result = await pool.query(
      `DELETE FROM expenses
       WHERE id = $1 AND branch_id = $2
       RETURNING id`,
      [req.params.id, branchId]
    );

    if (!result.rows.length) {
      throw new HttpError(404, 'Expense record not found.');
    }

    return res.json({
      success: true,
      message: 'Expense deleted successfully.'
    });
  } catch (error) {
    next(error);
  }
}

async function getExpenseSummary(req, res, next) {
  try {
    const branchId = await getUserBranch(req.user.sub);

    const summaryResult = await pool.query(
      `SELECT
         COUNT(*)::int AS total_records,
         COALESCE(SUM(amount), 0)::numeric(14,2) AS total_expenses,
         COALESCE(
           SUM(amount) FILTER (
             WHERE expense_date >= DATE_TRUNC('month', CURRENT_DATE)::date
               AND expense_date < (
                 DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month'
               )::date
           ),
           0
         )::numeric(14,2) AS this_month
       FROM expenses
       WHERE branch_id = $1`,
      [branchId]
    );

    const categoryResult = await pool.query(
      `SELECT
         category,
         COUNT(*)::int AS expense_count,
         SUM(amount)::numeric(14,2) AS total_amount
       FROM expenses
       WHERE branch_id = $1
         AND expense_date >= DATE_TRUNC('month', CURRENT_DATE)::date
       GROUP BY category
       ORDER BY SUM(amount) DESC`,
      [branchId]
    );

    return res.json({
      success: true,
      summary: summaryResult.rows[0],
      categoryBreakdown: categoryResult.rows
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getExpenses,
  getExpenseById,
  createExpense,
  updateExpense,
  deleteExpense,
  getExpenseSummary
};