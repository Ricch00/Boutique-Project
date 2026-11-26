
const { z } = require('zod');
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

const purchaseSchema = z.object({
  supplierId: z.string().uuid().nullable().optional(),
  referenceNo: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(5000).nullable().optional(),
  items: z.array(
    z.object({
      productId: z.string().uuid(),
      quantity: z.number().positive(),
      unitCost: z.number().nonnegative()
    })
  ).min(1)
});

function toCents(value) {
  return Math.round(Number(value) * 100);
}

function toMilliUnits(value) {
  const scaled = Number(value) * 1000;

  if (!Number.isFinite(scaled) || Math.abs(scaled - Math.round(scaled)) > 0.000001) {
    throw new HttpError(400, 'Quantities may have a maximum of 3 decimal places.');
  }

  return Math.round(scaled);
}

function formatMoney(cents) {
  return (cents / 100).toFixed(2);
}

// GET /api/purchases
async function getPurchases(req, res, next) {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
    const offset = (page - 1) * limit;
    const search = String(req.query.search || '').trim();

    const userResult = await pool.query(
      'SELECT branch_id FROM users WHERE id = $1 AND is_active = TRUE',
      [req.user.sub]
    );

    if (!userResult.rowCount || !userResult.rows[0].branch_id) {
      throw new HttpError(403, 'Your user account is not assigned to a branch.');
    }

    const branchId = userResult.rows[0].branch_id;
    const searchTerm = `%${search}%`;

    const result = await pool.query(
      `SELECT
         p.*,
         s.name AS supplier_name,
         u.full_name AS created_by_name,
         COUNT(pi.id)::int AS item_count
       FROM purchases p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       LEFT JOIN users u ON u.id = p.created_by
       LEFT JOIN purchase_items pi ON pi.purchase_id = p.id
       WHERE p.branch_id = $1
         AND (
           p.reference_no ILIKE $2
           OR s.name ILIKE $2
           OR p.status ILIKE $2
         )
       GROUP BY p.id, s.name, u.full_name
       ORDER BY p.created_at DESC
       LIMIT $3 OFFSET $4`,
      [branchId, searchTerm, limit, offset]
    );

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM purchases p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       WHERE p.branch_id = $1
         AND (
           p.reference_no ILIKE $2
           OR s.name ILIKE $2
           OR p.status ILIKE $2
         )`,
      [branchId, searchTerm]
    );

    const total = countResult.rows[0].total;

    res.json({
      success: true,
      purchases: result.rows,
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

// GET /api/purchases/:id
async function getPurchaseById(req, res, next) {
  try {
    const idCheck = z.string().uuid().safeParse(req.params.id);

    if (!idCheck.success) {
      throw new HttpError(400, 'Invalid purchase ID.');
    }

    const userResult = await pool.query(
      'SELECT branch_id FROM users WHERE id = $1 AND is_active = TRUE',
      [req.user.sub]
    );

    if (!userResult.rowCount || !userResult.rows[0].branch_id) {
      throw new HttpError(403, 'Your user account is not assigned to a branch.');
    }

    const purchaseResult = await pool.query(
      `SELECT
         p.*,
         s.name AS supplier_name,
         s.phone AS supplier_phone,
         s.email AS supplier_email,
         u.full_name AS created_by_name
       FROM purchases p
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       LEFT JOIN users u ON u.id = p.created_by
       WHERE p.id = $1 AND p.branch_id = $2`,
      [req.params.id, userResult.rows[0].branch_id]
    );

    if (!purchaseResult.rowCount) {
      throw new HttpError(404, 'Purchase not found.');
    }

    const itemsResult = await pool.query(
      `SELECT
         pi.id,
         pi.product_id,
         pr.name AS product_name,
         pr.sku,
         pi.quantity,
         pi.unit_cost,
         pi.line_total
       FROM purchase_items pi
       JOIN products pr ON pr.id = pi.product_id
       WHERE pi.purchase_id = $1
       ORDER BY pr.name`,
      [req.params.id]
    );

    res.json({
      success: true,
      purchase: purchaseResult.rows[0],
      items: itemsResult.rows
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/purchases
// Creates a draft. It does NOT change stock.
async function createPurchase(req, res, next) {
  const parsed = purchaseSchema.safeParse(req.body);

  if (!parsed.success) {
    return next(new HttpError(400, 'Provide valid purchase information and at least one item.'));
  }

  const data = parsed.data;
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const userResult = await client.query(
      `SELECT branch_id
       FROM users
       WHERE id = $1 AND is_active = TRUE
       FOR SHARE`,
      [req.user.sub]
    );

    if (!userResult.rowCount || !userResult.rows[0].branch_id) {
      throw new HttpError(403, 'Your user account is not assigned to a branch.');
    }

    const branchId = userResult.rows[0].branch_id;

    if (data.supplierId) {
      const supplierResult = await client.query(
        'SELECT id FROM suppliers WHERE id = $1 AND is_active = TRUE',
        [data.supplierId]
      );

      if (!supplierResult.rowCount) {
        throw new HttpError(400, 'Selected supplier does not exist or is inactive.');
      }
    }

    const productIds = data.items.map((item) => item.productId);

    if (new Set(productIds).size !== productIds.length) {
      throw new HttpError(400, 'Each product should appear only once in a purchase.');
    }

    const preparedItems = [];
    let subtotalCents = 0;

    for (const item of data.items) {
      const quantityMilli = toMilliUnits(item.quantity);
      const unitCostCents = toCents(item.unitCost);

      if (quantityMilli <= 0 || unitCostCents < 0) {
        throw new HttpError(400, 'Purchase quantities and costs must be valid.');
      }

      const productResult = await client.query(
        `SELECT id, name, sku
         FROM products
         WHERE id = $1 AND is_active = TRUE
         FOR SHARE`,
        [item.productId]
      );

      if (!productResult.rowCount) {
        throw new HttpError(400, 'A selected product does not exist or is inactive.');
      }

      const lineTotalCents = Math.round(
        (quantityMilli * unitCostCents) / 1000
      );

      subtotalCents += lineTotalCents;

      preparedItems.push({
        productId: item.productId,
        quantity: (quantityMilli / 1000).toFixed(3),
        unitCost: formatMoney(unitCostCents),
        product: productResult.rows[0]
      });
    }

    const purchaseResult = await client.query(
      `INSERT INTO purchases (
         branch_id,
         supplier_id,
         created_by,
         reference_no,
         status,
         subtotal,
         notes
       )
       VALUES ($1, $2, $3, $4, 'draft', $5, $6)
       RETURNING *`,
      [
        branchId,
        data.supplierId || null,
        req.user.sub,
        data.referenceNo || null,
        formatMoney(subtotalCents),
        data.notes || null
      ]
    );

    const purchase = purchaseResult.rows[0];

    for (const item of preparedItems) {
      await client.query(
        `INSERT INTO purchase_items (
           purchase_id,
           product_id,
           quantity,
           unit_cost
         )
         VALUES ($1, $2, $3, $4)`,
        [
          purchase.id,
          item.productId,
          item.quantity,
          item.unitCost
        ]
      );
    }

    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      message: 'Purchase draft created successfully.',
      purchase,
      items: preparedItems
    });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
}

// POST /api/purchases/:id/receive
async function receivePurchase(req, res, next) {
  const idCheck = z.string().uuid().safeParse(req.params.id);

  if (!idCheck.success) {
    return next(new HttpError(400, 'Invalid purchase ID.'));
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const userResult = await client.query(
      'SELECT branch_id FROM users WHERE id = $1 AND is_active = TRUE',
      [req.user.sub]
    );

    if (!userResult.rowCount || !userResult.rows[0].branch_id) {
      throw new HttpError(403, 'Your user account is not assigned to a branch.');
    }

    const branchId = userResult.rows[0].branch_id;
    const purchaseResult = await client.query(
      `SELECT id, status
       FROM purchases
       WHERE id = $1 AND branch_id = $2
       FOR UPDATE`,
      [req.params.id, branchId]
    );

    if (!purchaseResult.rowCount) {
      throw new HttpError(404, 'Purchase not found.');
    }

    if (purchaseResult.rows[0].status !== 'draft') {
      throw new HttpError(409, 'Only draft purchases can be received.');
    }

    const itemsResult = await client.query(
      `SELECT product_id, quantity
       FROM purchase_items
       WHERE purchase_id = $1
       ORDER BY product_id
       FOR SHARE`,
      [req.params.id]
    );

    if (!itemsResult.rowCount) {
      throw new HttpError(409, 'This purchase has no items to receive.');
    }

    for (const item of itemsResult.rows) {
      await client.query(
        `INSERT INTO stock_balances (branch_id, product_id, quantity)
         VALUES ($1, $2, 0)
         ON CONFLICT (branch_id, product_id) DO NOTHING`,
        [branchId, item.product_id]
      );

      await client.query(
        `UPDATE stock_balances
         SET quantity = quantity + $1, updated_at = NOW()
         WHERE branch_id = $2 AND product_id = $3`,
        [item.quantity, branchId, item.product_id]
      );

      await client.query(
        `INSERT INTO stock_movements (
           branch_id, product_id, user_id, movement_type,
           quantity_change, reference_type, reference_id, note
         )
         VALUES ($1, $2, $3, 'purchase', $4, 'purchase', $5, $6)`,
        [
          branchId,
          item.product_id,
          req.user.sub,
          item.quantity,
          req.params.id,
          'Purchase received'
        ]
      );
    }

    const updatedPurchase = await client.query(
      `UPDATE purchases
       SET status = 'received', received_at = NOW()
       WHERE id = $1
       RETURNING id, status, received_at`,
      [req.params.id]
    );

    await client.query('COMMIT');

    res.json({
      success: true,
      message: 'Purchase received. Inventory updated.',
      purchase: updatedPurchase.rows[0]
    });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
}

// PATCH /api/purchases/:id/cancel
async function cancelPurchase(req, res, next) {
  const idCheck = z.string().uuid().safeParse(req.params.id);

  if (!idCheck.success) {
    return next(new HttpError(400, 'Invalid purchase ID.'));
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const userResult = await client.query(
      'SELECT branch_id FROM users WHERE id = $1 AND is_active = TRUE',
      [req.user.sub]
    );

    if (!userResult.rowCount || !userResult.rows[0].branch_id) {
      throw new HttpError(403, 'Your user account is not assigned to a branch.');
    }

    const purchaseResult = await client.query(
      `SELECT id, status
       FROM purchases
       WHERE id = $1 AND branch_id = $2
       FOR UPDATE`,
      [req.params.id, userResult.rows[0].branch_id]
    );

    if (!purchaseResult.rowCount) {
      throw new HttpError(404, 'Purchase not found.');
    }

    if (purchaseResult.rows[0].status !== 'draft') {
      throw new HttpError(409, 'Only draft purchases can be cancelled.');
    }

    const updatedPurchase = await client.query(
      `UPDATE purchases
       SET status = 'cancelled'
       WHERE id = $1
       RETURNING id, status`,
      [req.params.id]
    );

    await client.query('COMMIT');

    res.json({
      success: true,
      message: 'Purchase cancelled successfully.',
      purchase: updatedPurchase.rows[0]
    });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
}

module.exports = {
  getPurchases,
  getPurchaseById,
  createPurchase,
  receivePurchase,
  cancelPurchase
};