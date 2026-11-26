
const { z } = require('zod');
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

const supplierSchema = z.object({
  name: z.string().trim().min(2).max(150),
  contactPerson: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email().max(255).optional().nullable().or(z.literal('')),
  address: z.string().trim().max(5000).optional().nullable()
});

function normalizeSupplier(data) {
  return {
    name: data.name,
    contactPerson: data.contactPerson || null,
    phone: data.phone || null,
    email: data.email ? data.email.toLowerCase().trim() : null,
    address: data.address || null
  };
}

// GET /api/suppliers
async function getSuppliers(req, res, next) {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
    );
    const offset = (page - 1) * limit;
    const search = String(req.query.search || '').trim();

    const result = await pool.query(
      `SELECT *
       FROM suppliers
       WHERE is_active = TRUE
         AND (
           name ILIKE $1
           OR contact_person ILIKE $1
           OR phone ILIKE $1
           OR email ILIKE $1
         )
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [`%${search}%`, limit, offset]
    );

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM suppliers
       WHERE is_active = TRUE
         AND (
           name ILIKE $1
           OR contact_person ILIKE $1
           OR phone ILIKE $1
           OR email ILIKE $1
         )`,
      [`%${search}%`]
    );

    const total = countResult.rows[0].total;

    res.json({
      success: true,
      suppliers: result.rows,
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

// POST /api/suppliers
async function createSupplier(req, res, next) {
  try {
    const parsed = supplierSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(400, 'Please provide valid supplier information.');
    }

    const supplier = normalizeSupplier(parsed.data);

    const result = await pool.query(
      `INSERT INTO suppliers (
        name, contact_person, phone, email, address
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *`,
      [
        supplier.name,
        supplier.contactPerson,
        supplier.phone,
        supplier.email,
        supplier.address
      ]
    );

    res.status(201).json({
      success: true,
      message: 'Supplier registered successfully.',
      supplier: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/suppliers/:id
async function getSupplierById(req, res, next) {
  try {
    const idSchema = z.string().uuid().safeParse(req.params.id);

    if (!idSchema.success) {
      throw new HttpError(400, 'Invalid supplier ID.');
    }

    const result = await pool.query(
      `SELECT *
       FROM suppliers
       WHERE id = $1`,
      [req.params.id]
    );

    if (!result.rowCount) {
      throw new HttpError(404, 'Supplier not found.');
    }

    res.json({
      success: true,
      supplier: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

// PUT /api/suppliers/:id
async function updateSupplier(req, res, next) {
  try {
    const idSchema = z.string().uuid().safeParse(req.params.id);

    if (!idSchema.success) {
      throw new HttpError(400, 'Invalid supplier ID.');
    }

    const parsed = supplierSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(400, 'Please provide valid supplier information.');
    }

    const supplier = normalizeSupplier(parsed.data);

    const result = await pool.query(
      `UPDATE suppliers
       SET name = $1,
           contact_person = $2,
           phone = $3,
           email = $4,
           address = $5
       WHERE id = $6
       RETURNING *`,
      [
        supplier.name,
        supplier.contactPerson,
        supplier.phone,
        supplier.email,
        supplier.address,
        req.params.id
      ]
    );

    if (!result.rowCount) {
      throw new HttpError(404, 'Supplier not found.');
    }

    res.json({
      success: true,
      message: 'Supplier updated successfully.',
      supplier: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

// PATCH /api/suppliers/:id/deactivate
async function deactivateSupplier(req, res, next) {
  try {
    const idSchema = z.string().uuid().safeParse(req.params.id);

    if (!idSchema.success) {
      throw new HttpError(400, 'Invalid supplier ID.');
    }

    const result = await pool.query(
      `UPDATE suppliers
       SET is_active = FALSE
       WHERE id = $1 AND is_active = TRUE
       RETURNING id, name, is_active`,
      [req.params.id]
    );

    if (!result.rowCount) {
      throw new HttpError(404, 'Active supplier not found.');
    }

    res.json({
      success: true,
      message: 'Supplier deactivated successfully.',
      supplier: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getSuppliers,
  createSupplier,
  getSupplierById,
  updateSupplier,
  deactivateSupplier
};
