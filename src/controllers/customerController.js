
const { z } = require('zod');
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

const customerSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().max(255).optional().nullable().or(z.literal('')),
  notes: z.string().trim().max(5000).optional().nullable()
});

function normalizeCustomer(data) {
  return {
    fullName: data.fullName,
    phone: data.phone || null,
    email: data.email ? data.email.toLowerCase() : null,
    notes: data.notes || null
  };
}

// GET /api/customers
async function getCustomers(req, res, next) {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
    );
    const offset = (page - 1) * limit;
    const search = String(req.query.search || '').trim();

    const result = await pool.query(
      `SELECT id, full_name, phone, email, notes, created_at
       FROM customers
       WHERE (
         $1 = ''
         OR full_name ILIKE '%' || $1 || '%'
         OR phone ILIKE '%' || $1 || '%'
         OR email ILIKE '%' || $1 || '%'
       )
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [search, limit, offset]
    );

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM customers
       WHERE (
         $1 = ''
         OR full_name ILIKE '%' || $1 || '%'
         OR phone ILIKE '%' || $1 || '%'
         OR email ILIKE '%' || $1 || '%'
       )`,
      [search]
    );

    const total = countResult.rows[0].total;

    res.json({
      success: true,
      customers: result.rows,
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

// POST /api/customers
async function createCustomer(req, res, next) {
  try {
    const parsed = customerSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(400, 'Enter a valid customer name and contact details.');
    }

    const customer = normalizeCustomer(parsed.data);

    const result = await pool.query(
      `INSERT INTO customers (full_name, phone, email, notes)
       VALUES ($1, $2, $3, $4)
       RETURNING id, full_name, phone, email, notes, created_at`,
      [
        customer.fullName,
        customer.phone,
        customer.email,
        customer.notes
      ]
    );

    res.status(201).json({
      success: true,
      message: 'Customer registered successfully.',
      customer: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/customers/:id
async function getCustomerById(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT id, full_name, phone, email, notes, created_at
       FROM customers
       WHERE id = $1`,
      [req.params.id]
    );

    if (!result.rowCount) {
      throw new HttpError(404, 'Customer not found.');
    }

    res.json({
      success: true,
      customer: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

// PUT /api/customers/:id
async function updateCustomer(req, res, next) {
  try {
    const parsed = customerSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(400, 'Enter valid customer information.');
    }

    const customer = normalizeCustomer(parsed.data);

    const result = await pool.query(
      `UPDATE customers
       SET full_name = $1,
           phone = $2,
           email = $3,
           notes = $4
       WHERE id = $5
       RETURNING id, full_name, phone, email, notes, created_at`,
      [
        customer.fullName,
        customer.phone,
        customer.email,
        customer.notes,
        req.params.id
      ]
    );

    if (!result.rowCount) {
      throw new HttpError(404, 'Customer not found.');
    }

    res.json({
      success: true,
      message: 'Customer information updated successfully.',
      customer: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/customers/:id/purchases
async function getCustomerPurchases(req, res, next) {
  try {
    const customerResult = await pool.query(
      'SELECT id FROM customers WHERE id = $1',
      [req.params.id]
    );

    if (!customerResult.rowCount) {
      throw new HttpError(404, 'Customer not found.');
    }

    const result = await pool.query(
      `SELECT
         s.id,
         s.receipt_no,
         s.subtotal,
         s.discount_amount,
         s.tax_amount,
         s.total_amount,
         s.currency,
         s.status,
         s.created_at,
         u.full_name AS cashier_name,
         COALESCE(
           (SELECT SUM(si.quantity)
            FROM sale_items si
            WHERE si.sale_id = s.id),
           0
         ) AS total_items
       FROM sales s
       LEFT JOIN users u ON u.id = s.cashier_id
       WHERE s.customer_id = $1
       ORDER BY s.created_at DESC`,
      [req.params.id]
    );

    res.json({
      success: true,
      purchases: result.rows
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getCustomers,
  createCustomer,
  getCustomerById,
  updateCustomer,
  getCustomerPurchases
};
