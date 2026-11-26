
const { z } = require('zod');
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

const categorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).nullable().optional()
});

// CREATE CATEGORY
async function createCategory(req, res, next) {
  try {
    const parsed = categorySchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(400, 'Invalid category information.');
    }

    const { name, description } = parsed.data;

    const result = await pool.query(
      `INSERT INTO categories (name, description)
       VALUES ($1, $2)
       RETURNING *`,
      [name, description || null]
    );

    res.status(201).json({
      success: true,
      message: 'Category created successfully.',
      category: result.rows[0]
    });

  } catch (error) {
    if (error.code === '23505') {
      return next(new HttpError(409, 'Category already exists.'));
    }
    next(error);
  }
}

// GET CATEGORIES
async function getCategories(req, res, next) {
  try {
    const result = await pool.query(
      `SELECT c.id, c.name, c.description,
              c.is_active,
              COUNT(p.id)::int AS product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id
       ${req.query.active === 'false' ? '' : 'WHERE c.is_active = TRUE'}
       GROUP BY c.id
       ORDER BY c.name`
    );

    res.json({
      success: true,
      categories: result.rows
    });

  } catch (error) {
    next(error);
  }
}

// UPDATE CATEGORY
async function updateCategory(req, res, next) {
  try {
    const parsed = categorySchema.partial().safeParse(req.body);

    if (!parsed.success || !Object.keys(parsed.data || {}).length) {
      throw new HttpError(400, 'Provide valid category information.');
    }

    const allowed = {
      name: 'name',
      description: 'description'
    };

    const values = [];
    const updates = [];

    for (const [key, value] of Object.entries(parsed.data)) {
      values.push(value);
      updates.push(`${allowed[key]} = $${values.length}`);
    }

    values.push(req.params.id);

    const result = await pool.query(
      `UPDATE categories
       SET ${updates.join(', ')}
       WHERE id = $${values.length}
       AND is_active = TRUE
       RETURNING *`,
      values
    );

    if (!result.rowCount) {
      throw new HttpError(404, 'Category not found.');
    }

    res.json({
      success: true,
      message: 'Category updated successfully.',
      category: result.rows[0]
    });

  } catch (error) {
    if (error.code === '23505') {
      return next(new HttpError(409, 'Category name already exists.'));
    }
    next(error);
  }
}

// DEACTIVATE CATEGORY
async function deleteCategory(req, res, next) {
  try {
    const used = await pool.query(
      `SELECT 1 FROM products
       WHERE category_id = $1
       AND is_active = TRUE
       LIMIT 1`,
      [req.params.id]
    );

    if (used.rowCount) {
      throw new HttpError(
        409,
        'This category still contains active products.'
      );
    }

    const result = await pool.query(
      `UPDATE categories
       SET is_active = FALSE
       WHERE id = $1
       AND is_active = TRUE
       RETURNING id`,
      [req.params.id]
    );

    if (!result.rowCount) {
      throw new HttpError(404, 'Category not found.');
    }

    res.json({
      success: true,
      message: 'Category deactivated successfully.'
    });

  } catch (error) {
    next(error);
  }
}

module.exports = {
  createCategory,
  getCategories,
  updateCategory,
  deleteCategory
};
