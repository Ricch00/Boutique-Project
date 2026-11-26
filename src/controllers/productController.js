
const { z } = require('zod');
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

const productSchema = z.object({
  sku: z.string().trim().min(1).max(60),
  barcode: z.string().trim().max(100).nullable().optional(),
  name: z.string().trim().min(2).max(180),
  description: z.string().trim().max(2000).nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  costPrice: z.coerce.number().min(0),
  sellingPrice: z.coerce.number().min(0),
  reorderLevel: z.coerce.number().min(0).default(0),
  unit: z.string().trim().min(1).max(30).default('piece')
});

const productQuery = `
  SELECT p.*, c.name AS category_name
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id
`;

function validateId(id) {
  const result = z.string().uuid().safeParse(id);
  if (!result.success) {
    throw new HttpError(400, 'Invalid product ID.');
  }
  return result.data;
}

function formatProduct(p) {
  return {
    id: p.id,
    sku: p.sku,
    barcode: p.barcode,
    name: p.name,
    description: p.description,
    category: p.category_id
      ? { id: p.category_id, name: p.category_name }
      : null,
    costPrice: Number(p.cost_price),
    sellingPrice: Number(p.selling_price),
    reorderLevel: Number(p.reorder_level),
    unit: p.unit,
    isActive: p.is_active,
    createdAt: p.created_at
  };
}

// CREATE PRODUCT
async function createProduct(req, res, next) {
  const client = await pool.connect();

  try {
    const parsed = productSchema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(400, 'Invalid product information.');
    }

    const data = parsed.data;

    await client.query('BEGIN');

    const branch = await client.query(
      `SELECT id FROM branches
       WHERE is_active = TRUE`
    );

    if (!branch.rowCount) {
      throw new HttpError(400, 'No active branch found.');
    }

    const result = await client.query(
      `INSERT INTO products
       (sku, barcode, name, description, category_id,
        cost_price, selling_price, reorder_level, unit)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       RETURNING *`,
      [
        data.sku,
        data.barcode || null,
        data.name,
        data.description || null,
        data.categoryId || null,
        data.costPrice,
        data.sellingPrice,
        data.reorderLevel,
        data.unit
      ]
    );

    // Initialize stock at zero for every active branch.
    await client.query(
      `INSERT INTO stock_balances
       (branch_id, product_id, quantity)
       SELECT id, $1, 0
       FROM branches
       WHERE is_active = TRUE
       ON CONFLICT (branch_id, product_id) DO NOTHING`,
      [result.rows[0].id]
    );

    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      message: 'Product created successfully.',
      product: formatProduct(result.rows[0])
    });

  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {}

    if (error.code === '23505') {
      return next(new HttpError(409, 'SKU or barcode already exists.'));
    }

    if (error.code === '23503') {
      return next(new HttpError(400, 'Invalid category.'));
    }

    next(error);
  } finally {
    client.release();
  }
}

// GET ALL PRODUCTS
async function getProducts(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(
      100,
      Math.max(1, parseInt(req.query.limit) || 20)
    );

    const offset = (page - 1) * limit;
    const search = (req.query.search || '').trim();

    const values = [];
    const conditions = [];

    if (req.query.active !== 'false') {
      conditions.push('p.is_active = TRUE');
    }

    if (search) {
      values.push(`%${search}%`);
      conditions.push(`
        (p.name ILIKE $${values.length}
        OR p.sku ILIKE $${values.length}
        OR COALESCE(p.barcode, '') ILIKE $${values.length})
      `);
    }

    const where = conditions.length
      ? `WHERE ${conditions.join(' AND ')}`
      : '';

    const count = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM products p ${where}`,
      values
    );

    const result = await pool.query(
      `${productQuery}
       ${where}
       ORDER BY p.created_at DESC
       LIMIT $${values.length + 1}
       OFFSET $${values.length + 2}`,
      [...values, limit, offset]
    );

    res.json({
      success: true,
      pagination: {
        page,
        limit,
        total: count.rows[0].total,
        pages: Math.ceil(count.rows[0].total / limit)
      },
      products: result.rows.map(formatProduct)
    });

  } catch (error) {
    next(error);
  }
}

// GET SINGLE PRODUCT
async function getProduct(req, res, next) {
  try {
    const id = validateId(req.params.id);

    const result = await pool.query(
      `${productQuery} WHERE p.id = $1`,
      [id]
    );

    if (!result.rowCount) {
      throw new HttpError(404, 'Product not found.');
    }

    const stockValues = [id];
    let stockBranchCondition = '';

    if (req.user.role !== 'admin') {
      if (!req.user.branchId) {
        throw new HttpError(403, 'Your account is not assigned to a branch.');
      }

      stockValues.push(req.user.branchId);
      stockBranchCondition = ' AND s.branch_id = $2';
    }

    const stock = await pool.query(
      `SELECT b.name, s.quantity
       FROM stock_balances s
       JOIN branches b ON b.id = s.branch_id
       WHERE s.product_id = $1${stockBranchCondition}`,
      stockValues
    );

    res.json({
      success: true,
      product: {
        ...formatProduct(result.rows[0]),
        stockByBranch: stock.rows.map(row => ({
          branchName: row.name,
          quantity: Number(row.quantity)
        }))
      }
    });

  } catch (error) {
    next(error);
  }
}

// UPDATE PRODUCT
async function updateProduct(req, res, next) {
  try {
    const id = validateId(req.params.id);

    const schema = productSchema.partial().refine(
      data => Object.keys(data).length > 0
    );

    const parsed = schema.safeParse(req.body);

    if (!parsed.success) {
      throw new HttpError(400, 'Provide valid product fields.');
    }

    const columns = {
      sku: 'sku',
      barcode: 'barcode',
      name: 'name',
      description: 'description',
      categoryId: 'category_id',
      costPrice: 'cost_price',
      sellingPrice: 'selling_price',
      reorderLevel: 'reorder_level',
      unit: 'unit'
    };

    const values = [];
    const updates = [];

    for (const [key, value] of Object.entries(parsed.data)) {
      values.push(value === '' && key === 'barcode' ? null : value);
      updates.push(`${columns[key]} = $${values.length}`);
    }

    updates.push('updated_at = NOW()');
    values.push(id);

    const result = await pool.query(
      `UPDATE products
       SET ${updates.join(', ')}
       WHERE id = $${values.length}
       AND is_active = TRUE
       RETURNING id`,
      values
    );

    if (!result.rowCount) {
      throw new HttpError(404, 'Product not found.');
    }

    res.json({
      success: true,
      message: 'Product updated successfully.'
    });

  } catch (error) {
    if (error.code === '23505') {
      return next(new HttpError(409, 'SKU or barcode already exists.'));
    }
    if (error.code === '23503') {
      return next(new HttpError(400, 'Invalid category.'));
    }
    next(error);
  }
}

// SOFT DELETE PRODUCT
async function deleteProduct(req, res, next) {
  try {
    const id = validateId(req.params.id);

    const result = await pool.query(
      `UPDATE products
       SET is_active = FALSE,
           updated_at = NOW()
       WHERE id = $1
       AND is_active = TRUE
       RETURNING name`,
      [id]
    );

    if (!result.rowCount) {
      throw new HttpError(404, 'Product not found.');
    }

    res.json({
      success: true,
      message: 'Product deactivated successfully.'
    });

  } catch (error) {
    next(error);
  }
}
// LOOK UP PRODUCT BY BARCODE
async function getProductByBarcode(req, res, next) {
  try {
    const barcode = String(req.params.barcode || '').trim();

    if (!barcode) {
      throw new HttpError(400, 'Barcode is required.');
    }

    if (req.user.role !== 'admin' && !req.user.branchId) {
      throw new HttpError(403, 'Your account is not assigned to a branch.');
    }

    const result = await pool.query(
      `SELECT
          p.*,
          c.name AS category_name,
          COALESCE(sb.quantity, 0) AS available_stock
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN (
         SELECT product_id, SUM(quantity) AS quantity
         FROM stock_balances
         WHERE ($2::uuid IS NULL OR branch_id = $2)
         GROUP BY product_id
       ) sb ON sb.product_id = p.id
       WHERE p.barcode = $1
       AND p.is_active = TRUE
       LIMIT 1`,
      [barcode, req.user.role === 'admin' ? null : req.user.branchId]
    );

    if (!result.rowCount) {
      throw new HttpError(404, 'No active product found with this barcode.');
    }

    const product = formatProduct(result.rows[0]);
    if (req.user.role === 'cashier') {
      delete product.costPrice;
    }

    res.json({
      success: true,
      product: {
        ...product,
        availableStock: Number(result.rows[0].available_stock)
      }
    });

  } catch (error) {
    next(error);
  }
}

module.exports = {
  createProduct,
  getProducts,
  getProduct,
  getProductByBarcode,
  updateProduct,
  deleteProduct
};