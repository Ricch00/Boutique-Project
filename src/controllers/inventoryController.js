const { z } = require('zod');
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

const uuidSchema = z.string().uuid();

const receiveSchema = z.object({
  branchId: uuidSchema,
  supplierId: uuidSchema.nullable().optional(),
  referenceNo: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  items: z.array(
    z.object({
      productId: uuidSchema,
      quantity: z.number().positive(),
      unitCost: z.number().min(0)
    })
  ).min(1).max(100)
}).refine(
  data => new Set(data.items.map(item => item.productId)).size === data.items.length,
  { message: 'A product can only appear once per receiving transaction.' }
);

const adjustmentSchema = z.object({
  branchId: uuidSchema,
  productId: uuidSchema,
  quantityChange: z.number().finite().refine(value => value !== 0),
  note: z.string().trim().min(3).max(500)
});

const transferSchema = z.object({
  fromBranchId: uuidSchema,
  toBranchId: uuidSchema,
  productId: uuidSchema,
  quantity: z.number().positive(),
  note: z.string().trim().max(500).nullable().optional()
}).refine(
  data => data.fromBranchId !== data.toBranchId,
  { message: 'Source and destination branches must be different.' }
);

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message
  });
}

function validationError(res, error) {
  return sendError(res, 400, error.issues[0]?.message || 'Invalid request data.');
}

function databaseError(res, error) {
  if (error.statusCode) {
    return sendError(res, error.statusCode, error.message);
  }

  if (error.code === '23505') {
    return sendError(res, 409, 'A record with this reference already exists.');
  }

  if (error.code === '23503') {
    return sendError(res, 400, 'One of the supplied records does not exist.');
  }

  console.error('Inventory database error:', error);
  return sendError(res, 500, 'An inventory operation failed.');
}

function addBranchFilter(req, column, requestedBranchId, values, conditions) {
  if (req.user.role === 'admin') {
    if (requestedBranchId) {
      values.push(requestedBranchId);
      conditions.push(`${column} = $${values.length}`);
    }
    return;
  }

  if (!req.user.branchId) {
    throw new HttpError(403, 'Your account is not assigned to a branch.');
  }

  if (requestedBranchId && requestedBranchId !== req.user.branchId) {
    throw new HttpError(403, 'You can only access inventory for your assigned branch.');
  }

  values.push(req.user.branchId);
  conditions.push(`${column} = $${values.length}`);
}

// --------------------------------------------------
// RECEIVE STOCK
// Creates a purchase and increases stock balances.
// --------------------------------------------------
async function receiveStock(req, res) {
  const parsed = receiveSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error);

  const { branchId, supplierId, referenceNo, notes, items } = parsed.data;
  const userId = req.user?.sub;

  if (!userId) return sendError(res, 401, 'Authentication required.');
  if (req.user.role !== 'admin' && req.user.branchId !== branchId) {
    return sendError(res, 403, 'You can only receive stock for your assigned branch.');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const branch = await client.query(
      'SELECT id FROM branches WHERE id = $1 FOR SHARE',
      [branchId]
    );

    if (!branch.rowCount) {
      await client.query('ROLLBACK');
      return sendError(res, 404, 'Branch not found.');
    }

    const purchaseResult = await client.query(
      `INSERT INTO purchases
        (branch_id, supplier_id, created_by, reference_no, status, notes, received_at)
       VALUES ($1, $2, $3, $4, 'received', $5, NOW())
       RETURNING id, reference_no, status, received_at`,
      [branchId, supplierId || null, userId, referenceNo || null, notes || null]
    );

    const purchase = purchaseResult.rows[0];

    for (const item of items) {
      const product = await client.query(
        'SELECT id FROM products WHERE id = $1 FOR SHARE',
        [item.productId]
      );

      if (!product.rowCount) {
        throw Object.assign(new Error('A product was not found.'), {
          statusCode: 404
        });
      }

      await client.query(
        `INSERT INTO purchase_items
          (purchase_id, product_id, quantity, unit_cost)
         VALUES ($1, $2, $3, $4)`,
        [purchase.id, item.productId, item.quantity, item.unitCost]
      );

      await client.query(
        `INSERT INTO stock_balances (branch_id, product_id, quantity)
         VALUES ($1, $2, 0)
         ON CONFLICT (branch_id, product_id) DO NOTHING`,
        [branchId, item.productId]
      );

      await client.query(
        `UPDATE stock_balances
         SET quantity = quantity + $1, updated_at = NOW()
         WHERE branch_id = $2 AND product_id = $3`,
        [item.quantity, branchId, item.productId]
      );

      await client.query(
        `INSERT INTO stock_movements
          (branch_id, product_id, user_id, movement_type,
           quantity_change, reference_type, reference_id, note)
         VALUES ($1, $2, $3, 'purchase', $4, 'purchase', $5, $6)`,
        [
          branchId,
          item.productId,
          userId,
          item.quantity,
          purchase.id,
          notes || 'Stock received'
        ]
      );
    }

    const subtotalResult = await client.query(
      `UPDATE purchases
       SET subtotal = (
         SELECT COALESCE(SUM(line_total), 0)
         FROM purchase_items
         WHERE purchase_id = $1
       )
       WHERE id = $1
       RETURNING subtotal`,
      [purchase.id]
    );

    await client.query('COMMIT');

    return res.status(201).json({
      success: true,
      message: 'Stock received successfully.',
      purchase: {
        ...purchase,
        subtotal: subtotalResult.rows[0].subtotal
      }
    });
  } catch (error) {
    await client.query('ROLLBACK');

    if (error.statusCode) {
      return sendError(res, error.statusCode, error.message);
    }

    return databaseError(res, error);
  } finally {
    client.release();
  }
}

// --------------------------------------------------
// ADJUST STOCK
// Positive quantityChange increases stock.
// Negative quantityChange decreases stock.
// --------------------------------------------------
async function adjustStock(req, res) {
  const parsed = adjustmentSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error);

  const { branchId, productId, quantityChange, note } = parsed.data;
  const userId = req.user?.sub;

  if (!userId) return sendError(res, 401, 'Authentication required.');
  if (req.user.role !== 'admin' && req.user.branchId !== branchId) {
    return sendError(res, 403, 'You can only adjust stock for your assigned branch.');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO stock_balances (branch_id, product_id, quantity)
       VALUES ($1, $2, 0)
       ON CONFLICT (branch_id, product_id) DO NOTHING`,
      [branchId, productId]
    );

    const result = await client.query(
      `UPDATE stock_balances
       SET quantity = quantity + $1, updated_at = NOW()
       WHERE branch_id = $2
         AND product_id = $3
         AND quantity + $1 >= 0
       RETURNING quantity`,
      [quantityChange, branchId, productId]
    );

    if (!result.rowCount) {
      const existing = await client.query(
        `SELECT quantity FROM stock_balances
         WHERE branch_id = $1 AND product_id = $2`,
        [branchId, productId]
      );

      if (!existing.rowCount) {
        throw Object.assign(new Error('Branch or product not found.'), {
          statusCode: 404
        });
      }

      throw Object.assign(
        new Error('Adjustment rejected. Stock cannot become negative.'),
        { statusCode: 409 }
      );
    }

    await client.query(
      `INSERT INTO stock_movements
        (branch_id, product_id, user_id, movement_type,
         quantity_change, reference_type, note)
       VALUES ($1, $2, $3, 'adjustment', $4, 'adjustment', $5)`,
      [branchId, productId, userId, quantityChange, note]
    );

    await client.query('COMMIT');

    return res.json({
      success: true,
      message: 'Stock adjusted successfully.',
      newQuantity: result.rows[0].quantity
    });
  } catch (error) {
    await client.query('ROLLBACK');

    if (error.statusCode) {
      return sendError(res, error.statusCode, error.message);
    }

    return databaseError(res, error);
  } finally {
    client.release();
  }
}

// --------------------------------------------------
// TRANSFER STOCK BETWEEN BRANCHES
// --------------------------------------------------
async function transferStock(req, res) {
  const parsed = transferSchema.safeParse(req.body);
  if (!parsed.success) return validationError(res, parsed.error);

  const {
    fromBranchId,
    toBranchId,
    productId,
    quantity,
    note
  } = parsed.data;

  const userId = req.user?.sub;
  if (!userId) return sendError(res, 401, 'Authentication required.');
  if (req.user.role !== 'admin' && req.user.branchId !== fromBranchId) {
    return sendError(res, 403, 'You can only transfer stock from your assigned branch.');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO stock_balances (branch_id, product_id, quantity)
       VALUES ($1, $3, 0), ($2, $3, 0)
       ON CONFLICT (branch_id, product_id) DO NOTHING`,
      [fromBranchId, toBranchId, productId]
    );

    // Lock both balances in a consistent order.
    await client.query(
      `SELECT id FROM stock_balances
       WHERE product_id = $1
         AND branch_id IN ($2, $3)
       ORDER BY branch_id
       FOR UPDATE`,
      [productId, fromBranchId, toBranchId]
    );

    const sourceUpdate = await client.query(
      `UPDATE stock_balances
       SET quantity = quantity - $1, updated_at = NOW()
       WHERE branch_id = $2
         AND product_id = $3
         AND quantity >= $1
       RETURNING quantity`,
      [quantity, fromBranchId, productId]
    );

    if (!sourceUpdate.rowCount) {
      const source = await client.query(
        `SELECT quantity FROM stock_balances
         WHERE branch_id = $1 AND product_id = $2`,
        [fromBranchId, productId]
      );

      if (!source.rowCount) {
        throw Object.assign(new Error('Source branch or product not found.'), {
          statusCode: 404
        });
      }

      throw Object.assign(
        new Error('Insufficient stock at the source branch.'),
        { statusCode: 409 }
      );
    }

    const destinationUpdate = await client.query(
      `UPDATE stock_balances
       SET quantity = quantity + $1, updated_at = NOW()
       WHERE branch_id = $2 AND product_id = $3
       RETURNING quantity`,
      [quantity, toBranchId, productId]
    );

    if (!destinationUpdate.rowCount) {
      throw new Error('Could not update destination stock.');
    }

    await client.query(
      `INSERT INTO stock_movements
        (branch_id, product_id, user_id, movement_type,
         quantity_change, reference_type, note)
       VALUES
        ($1, $3, $4, 'transfer_out', -$5, 'transfer', $6),
        ($2, $3, $4, 'transfer_in', $5, 'transfer', $6)`,
      [
        fromBranchId,
        toBranchId,
        productId,
        userId,
        quantity,
        note || 'Branch stock transfer'
      ]
    );

    await client.query('COMMIT');

    return res.json({
      success: true,
      message: 'Stock transferred successfully.',
      sourceQuantity: sourceUpdate.rows[0].quantity,
      destinationQuantity: destinationUpdate.rows[0].quantity
    });
  } catch (error) {
    await client.query('ROLLBACK');

    if (error.statusCode) {
      return sendError(res, error.statusCode, error.message);
    }

    return databaseError(res, error);
  } finally {
    client.release();
  }
}

// --------------------------------------------------
// VIEW STOCK BALANCES
// --------------------------------------------------
async function getStock(req, res) {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 20)
    );
    const offset = (page - 1) * limit;

    const values = [];
    const conditions = [];

    addBranchFilter(req, 'sb.branch_id', req.query.branchId, values, conditions);

    if (req.query.productId) {
      values.push(req.query.productId);
      conditions.push(`sb.product_id = $${values.length}`);
    }

    if (req.query.search) {
      values.push(`%${req.query.search}%`);
      conditions.push(
        `(p.name ILIKE $${values.length} OR p.sku ILIKE $${values.length} OR p.barcode ILIKE $${values.length})`
      );
    }

    const where = conditions.length
      ? `WHERE ${conditions.join(' AND ')}`
      : '';

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM stock_balances sb
       JOIN products p ON p.id = sb.product_id
       ${where}`,
      values
    );

    const result = await pool.query(
      `SELECT
         sb.id,
         sb.branch_id AS "branchId",
         b.name AS "branchName",
         sb.product_id AS "productId",
         p.name AS "productName",
         p.sku,
         p.barcode,
         p.reorder_level AS "reorderLevel",
         sb.quantity,
         sb.updated_at AS "updatedAt"
       FROM stock_balances sb
       JOIN products p ON p.id = sb.product_id
       JOIN branches b ON b.id = sb.branch_id
       ${where}
       ORDER BY p.name ASC
       LIMIT $${values.length + 1}
       OFFSET $${values.length + 2}`,
      [...values, limit, offset]
    );

    return res.json({
      success: true,
      pagination: {
        page,
        limit,
        total: countResult.rows[0].total
      },
      stock: result.rows
    });
  } catch (error) {
    return databaseError(res, error);
  }
}

// --------------------------------------------------
// LOW STOCK PRODUCTS
// --------------------------------------------------
async function getLowStock(req, res) {
  try {
    const values = [];
    let branchCondition = '';
    if (req.user.role !== 'admin') {
      if (!req.user.branchId) {
        throw new HttpError(403, 'Your account is not assigned to a branch.');
      }
      values.push(req.user.branchId);
      branchCondition = ' AND sb.branch_id = $1';
    }

    const result = await pool.query(
      `SELECT
         sb.branch_id AS "branchId",
         b.name AS "branchName",
         p.id AS "productId",
         p.name AS "productName",
         p.sku,
         sb.quantity,
         p.reorder_level AS "reorderLevel"
       FROM stock_balances sb
       JOIN products p ON p.id = sb.product_id
       JOIN branches b ON b.id = sb.branch_id
       WHERE sb.quantity <= p.reorder_level${branchCondition}
       ORDER BY sb.quantity ASC, p.name ASC`,
      values
    );

    return res.json({
      success: true,
      count: result.rowCount,
      products: result.rows
    });
  } catch (error) {
    return databaseError(res, error);
  }
}

// --------------------------------------------------
// STOCK MOVEMENT HISTORY
// --------------------------------------------------
async function getMovements(req, res) {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 20)
    );
    const offset = (page - 1) * limit;

    const values = [];
    const conditions = [];

    addBranchFilter(req, 'sm.branch_id', req.query.branchId, values, conditions);

    const filters = [
      ['productId', 'sm.product_id'],
      ['movementType', 'sm.movement_type']
    ];

    for (const [key, column] of filters) {
      if (req.query[key]) {
        values.push(req.query[key]);
        conditions.push(`${column} = $${values.length}`);
      }
    }

    const where = conditions.length
      ? `WHERE ${conditions.join(' AND ')}`
      : '';

    const result = await pool.query(
      `SELECT
         sm.id,
         sm.branch_id AS "branchId",
         b.name AS "branchName",
         sm.product_id AS "productId",
         p.name AS "productName",
         p.sku,
         sm.user_id AS "userId",
         u.full_name AS "userName",
         sm.movement_type AS "movementType",
         sm.quantity_change AS "quantityChange",
         sm.reference_type AS "referenceType",
         sm.reference_id AS "referenceId",
         sm.note,
         sm.created_at AS "createdAt"
       FROM stock_movements sm
       JOIN branches b ON b.id = sm.branch_id
       JOIN products p ON p.id = sm.product_id
       LEFT JOIN users u ON u.id = sm.user_id
       ${where}
       ORDER BY sm.created_at DESC
       LIMIT $${values.length + 1}
       OFFSET $${values.length + 2}`,
      [...values, limit, offset]
    );

    return res.json({
      success: true,
      movements: result.rows,
      page,
      limit
    });
  } catch (error) {
    return databaseError(res, error);
  }
}

// --------------------------------------------------
// INVENTORY SUMMARY
// --------------------------------------------------
async function getInventorySummary(req, res) {
  try {
    const values = [];
    let branchCondition = '';
    if (req.user.role !== 'admin') {
      if (!req.user.branchId) {
        throw new HttpError(403, 'Your account is not assigned to a branch.');
      }
      values.push(req.user.branchId);
      branchCondition = 'WHERE branch_id = $1';
    }

    const result = await pool.query(
      `SELECT
         COUNT(DISTINCT product_id)::int AS "productsTracked",
         COALESCE(SUM(quantity), 0) AS "totalUnits",
         COUNT(*) FILTER (
           WHERE quantity <= (
             SELECT reorder_level
             FROM products
             WHERE products.id = stock_balances.product_id
           )
         )::int AS "lowStockEntries",
         COALESCE(SUM(
           quantity * (
             SELECT cost_price
             FROM products
             WHERE products.id = stock_balances.product_id
           )
         ), 0) AS "stockCostValue"
       FROM stock_balances
       ${branchCondition}`,
      values
    );

    return res.json({
      success: true,
      summary: result.rows[0],
      currency: 'GHS'
    });
  } catch (error) {
    return databaseError(res, error);
  }
}

module.exports = {
  receiveStock,
  adjustStock,
  transferStock,
  getStock,
  getLowStock,
  getMovements,
  getInventorySummary
};