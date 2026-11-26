
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');
const crypto = require('crypto');

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function generateReturnNumber() {
  return `RET-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function getUserBranch(client, userId) {
  const result = await client.query(
    `SELECT branch_id
     FROM users
     WHERE id = $1 AND is_active = TRUE`,
    [userId]
  );

  if (!result.rows.length || !result.rows[0].branch_id) {
    throw new HttpError(403, 'Your account is not assigned to an active branch.');
  }

  return result.rows[0].branch_id;
}

// ============================================
// GET ALL RETURNS
// ============================================

 // ============================================
 // SEARCH SALES BY RECEIPT NUMBER
 // ============================================

async function searchSalesForReturn(req, res, next) {
  try {
    const branchId = await getUserBranch(pool, req.user.sub);
    const receiptNo = String(req.query.receiptNo || '').trim();

    if (receiptNo.length < 2) {
      throw new HttpError(400, 'Enter at least two characters of the receipt number.');
    }

    const result = await pool.query(
      `SELECT
          s.id,
          s.receipt_no,
          s.customer_id,
          s.total_amount,
          s.status,
          s.created_at
       FROM sales s
       WHERE s.branch_id = $1
         AND s.status = 'completed'
         AND s.receipt_no ILIKE $2
       ORDER BY s.created_at DESC
       LIMIT 20`,
      [branchId, `%${receiptNo}%`]
    );

    res.json({
      success: true,
      sales: result.rows
    });
  } catch (error) {
    next(error);
  }
}


// ============================================
// GET SALE AND RETURNABLE ITEMS
// ============================================

async function getSaleForReturn(req, res, next) {
  try {
    const branchId = await getUserBranch(pool, req.user.sub);
    const { saleId } = req.params;

    if (!UUID_REGEX.test(saleId)) {
      throw new HttpError(400, 'Invalid sale ID.');
    }

    const saleResult = await pool.query(
      `SELECT
          s.id,
          s.receipt_no,
          s.customer_id,
          s.cashier_id,
          s.subtotal,
          s.discount_amount,
          s.tax_amount,
          s.total_amount,
          s.currency,
          s.status,
          s.created_at
       FROM sales s
       WHERE s.id = $1
         AND s.branch_id = $2
         AND s.status = 'completed'`,
      [saleId, branchId]
    );

    if (!saleResult.rows.length) {
      throw new HttpError(404, 'Completed sale not found in your branch.');
    }

    const itemsResult = await pool.query(
      `SELECT
          si.id AS sale_item_id,
          si.product_id,
          si.product_name,
          si.sku,
          si.quantity AS sold_quantity,
          si.unit_price,
          si.discount_amount,
          si.line_total,

          COALESCE(returned.returned_quantity, 0) AS returned_quantity,

          GREATEST(
            si.quantity - COALESCE(returned.returned_quantity, 0),
            0
          ) AS remaining_quantity

       FROM sale_items si

       LEFT JOIN (
          SELECT
              sri.sale_item_id,
              SUM(sri.quantity) AS returned_quantity
          FROM sales_return_items sri
          JOIN sales_returns sr ON sr.id = sri.return_id
          WHERE sr.status = 'completed'
          GROUP BY sri.sale_item_id
       ) returned ON returned.sale_item_id = si.id

       WHERE si.sale_id = $1
       ORDER BY si.product_name`,
      [saleId]
    );

    res.json({
      success: true,
      sale: saleResult.rows[0],
      items: itemsResult.rows
    });
  } catch (error) {
    next(error);
  }
}

async function getReturns(req, res, next) {
  try {
    const branchId = await getUserBranch(pool, req.user.sub);

    const result = await pool.query(
      `SELECT
          r.id,
          r.return_no,
          r.sale_id,
          s.receipt_no,
          r.reason,
          r.subtotal,
          r.refund_amount,
          r.status,
          r.created_at,
          u.full_name AS processed_by_name,
          COALESCE(
            (SELECT SUM(f.amount)
             FROM refunds f
             WHERE f.return_id = r.id
               AND f.status = 'completed'),
            0
          ) AS refunded_amount,
          COALESCE(
            (SELECT SUM(f.amount)
             FROM refunds f
             WHERE f.return_id = r.id
               AND f.status = 'pending'),
            0
          ) AS pending_refund_amount
       FROM sales_returns r
       JOIN sales s ON s.id = r.sale_id
       JOIN users u ON u.id = r.processed_by
       WHERE r.branch_id = $1
       ORDER BY r.created_at DESC`,
      [branchId]
    );

    res.json({
      success: true,
      count: result.rows.length,
      returns: result.rows
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// GET ONE RETURN
// ============================================

async function getReturnById(req, res, next) {
  try {
    const branchId = await getUserBranch(pool, req.user.sub);
    const { id } = req.params;

    if (!UUID_REGEX.test(id)) {
      throw new HttpError(400, 'Invalid return ID.');
    }

    const result = await pool.query(
      `SELECT
          r.*,
          s.receipt_no,
          u.full_name AS processed_by_name
       FROM sales_returns r
       JOIN sales s ON s.id = r.sale_id
       JOIN users u ON u.id = r.processed_by
       WHERE r.id = $1 AND r.branch_id = $2`,
      [id, branchId]
    );

    if (!result.rows.length) {
      throw new HttpError(404, 'Return not found.');
    }

    const items = await pool.query(
      `SELECT
          id,
          return_id,
          sale_item_id,
          product_id,
          product_name,
          sku,
          quantity,
          unit_price,
          line_total,
          restock
       FROM sales_return_items
       WHERE return_id = $1
       ORDER BY product_name`,
      [id]
    );

    const refunds = await pool.query(
      `SELECT
          f.*,
          pm.name AS payment_method,
          u.full_name AS processed_by_name
       FROM refunds f
       JOIN payment_methods pm ON pm.id = f.payment_method_id
       JOIN users u ON u.id = f.processed_by
       WHERE f.return_id = $1
       ORDER BY f.created_at DESC`,
      [id]
    );

    res.json({
      success: true,
      return: result.rows[0],
      items: items.rows,
      refunds: refunds.rows
    });
  } catch (error) {
    next(error);
  }
}

// ============================================
// CREATE A RETURN
// ============================================

async function createReturn(req, res, next) {
  const client = await pool.connect();

  try {
    const {
      saleId,
      reason,
      items,
      refundMethodId
    } = req.body;

    if (!saleId || !UUID_REGEX.test(saleId)) {
      throw new HttpError(400, 'A valid sale ID is required.');
    }

    if (!reason || typeof reason !== 'string' || !reason.trim()) {
      throw new HttpError(400, 'A return reason is required.');
    }

    if (!Array.isArray(items) || items.length === 0) {
      throw new HttpError(400, 'At least one returned item is required.');
    }

    // Merge duplicate sale item entries.
    const itemMap = new Map();

    for (const item of items) {
      if (!item.saleItemId || !UUID_REGEX.test(item.saleItemId)) {
        throw new HttpError(400, 'Every returned item must have a valid sale item ID.');
      }

      const quantity = Number(item.quantity);

      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new HttpError(400, 'Return quantities must be greater than zero.');
      }

      if (item.restock !== undefined && typeof item.restock !== 'boolean') {
        throw new HttpError(400, 'The restock value must be true or false.');
      }

      const previous = itemMap.get(item.saleItemId);

      if (previous && previous.restock !== (item.restock !== false)) {
        throw new HttpError(400, 'Duplicate item entries must use the same restock decision.');
      }

      itemMap.set(item.saleItemId, {
        saleItemId: item.saleItemId,
        quantity: (previous ? previous.quantity : 0) + quantity,
        restock: item.restock !== false
      });
    }

    await client.query('BEGIN');

    const branchId = await getUserBranch(client, req.user.sub);

    // Lock the sale so two staff members cannot return the same
    // remaining quantity concurrently.
    const saleResult = await client.query(
      `SELECT *
       FROM sales
       WHERE id = $1 AND branch_id = $2
       FOR UPDATE`,
      [saleId, branchId]
    );

    if (!saleResult.rows.length) {
      throw new HttpError(404, 'Sale not found in your branch.');
    }

    const sale = saleResult.rows[0];

    if (sale.status !== 'completed') {
      throw new HttpError(400, 'Only completed sales can be returned.');
    }

    const preparedItems = [];
    let totalRefund = 0;

    for (const requested of itemMap.values()) {
      const saleItemResult = await client.query(
        `SELECT *
         FROM sale_items
         WHERE id = $1 AND sale_id = $2
         FOR UPDATE`,
        [requested.saleItemId, saleId]
      );

      if (!saleItemResult.rows.length) {
        throw new HttpError(404, 'One of the selected items does not belong to this sale.');
      }

      const saleItem = saleItemResult.rows[0];

      // Calculate how much of this item has already been returned.
      const returnedResult = await client.query(
        `SELECT COALESCE(SUM(ri.quantity), 0) AS returned_quantity
         FROM sales_return_items ri
         JOIN sales_returns sr ON sr.id = ri.return_id
         WHERE ri.sale_item_id = $1
           AND sr.status = 'completed'`,
        [saleItem.id]
      );

      const soldQuantity = Number(saleItem.quantity);
      const previouslyReturned = Number(returnedResult.rows[0].returned_quantity);
      const remainingQuantity = soldQuantity - previouslyReturned;

      if (requested.quantity > remainingQuantity + 0.000001) {
        throw new HttpError(
          400,
          `Cannot return ${requested.quantity} of ${saleItem.product_name}. Only ${Math.max(0, remainingQuantity)} remains eligible for return.`
        );
      }

      // Use the actual line total, which accounts for the item's
      // discount, rather than trusting a price from the frontend.
      const lineRefund = Math.round(
        (Number(saleItem.line_total) / soldQuantity) *
        requested.quantity * 100
      ) / 100;

      totalRefund += lineRefund;

      preparedItems.push({
        saleItem,
        quantity: requested.quantity,
        restock: requested.restock,
        lineTotal: lineRefund
      });
    }

    totalRefund = Math.round(totalRefund * 100) / 100;

    if (totalRefund > 0) {
      const methodId = Number(refundMethodId);

      if (!Number.isInteger(methodId) || methodId <= 0) {
        throw new HttpError(400, 'Select a valid refund payment method.');
      }

      const methodResult = await client.query(
        `SELECT id
         FROM payment_methods
         WHERE id = $1 AND is_active = TRUE`,
        [methodId]
      );

      if (!methodResult.rows.length) {
        throw new HttpError(400, 'The selected refund payment method is unavailable.');
      }
    }

    const returnNo = generateReturnNumber();

    const returnResult = await client.query(
      `INSERT INTO sales_returns (
          branch_id,
          sale_id,
          processed_by,
          return_no,
          reason,
          subtotal,
          refund_amount,
          status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $6, 'completed')
       RETURNING *`,
      [
        branchId,
        saleId,
        req.user.sub,
        returnNo,
        reason.trim(),
        totalRefund
      ]
    );

    const returnRecord = returnResult.rows[0];

    for (const item of preparedItems) {
      const saleItem = item.saleItem;

      await client.query(
        `INSERT INTO sales_return_items (
            return_id,
            sale_item_id,
            product_id,
            product_name,
            sku,
            quantity,
            unit_price,
            unit_cost,
            line_total,
            restock
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          returnRecord.id,
          saleItem.id,
          saleItem.product_id,
          saleItem.product_name,
          saleItem.sku,
          item.quantity,
          saleItem.unit_price,
          saleItem.unit_cost,
          item.lineTotal,
          item.restock
        ]
      );

      if (item.restock) {
        // Lock and verify the existing stock balance.
        const stockResult = await client.query(
          `SELECT id
           FROM stock_balances
           WHERE branch_id = $1 AND product_id = $2
           FOR UPDATE`,
          [branchId, saleItem.product_id]
        );

        if (stockResult.rows.length !== 1) {
          throw new HttpError(
            409,
            `Expected exactly one stock balance for ${saleItem.product_name}. Found ${stockResult.rows.length}. Check stock data before processing this return.`
          );
        }

        await client.query(
          `UPDATE stock_balances
           SET quantity = quantity + $1,
               updated_at = NOW()
           WHERE id = $2`,
          [item.quantity, stockResult.rows[0].id]
        );

        await client.query(
          `INSERT INTO stock_movements (
              branch_id,
              product_id,
              user_id,
              movement_type,
              quantity_change,
              reference_type,
              reference_id,
              note
           )
           VALUES ($1, $2, $3, 'return', $4, 'sales_return', $5, $6)`,
          [
            branchId,
            saleItem.product_id,
            req.user.sub,
            item.quantity,
            returnRecord.id,
            `Stock restored from return ${returnNo}`
          ]
        );
      }
    }

    // Record the refund as pending. A staff member must confirm
    // that the money was actually refunded before it is completed.
    if (totalRefund > 0) {
      await client.query(
        `INSERT INTO refunds (
            return_id,
            payment_method_id,
            processed_by,
            amount,
            status
         )
         VALUES ($1, $2, $3, $4, 'pending')`,
        [
          returnRecord.id,
          Number(refundMethodId),
          req.user.sub,
          totalRefund
        ]
      );
    }

    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      message: 'Return recorded successfully. Refund is pending confirmation.',
      return: returnRecord
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
}

// ============================================
// CONFIRM A REFUND
// ============================================

async function completeRefund(req, res, next) {
  const client = await pool.connect();

  try {
    const { returnId } = req.params;
    const { providerReference, note } = req.body;

    if (!UUID_REGEX.test(returnId)) {
      throw new HttpError(400, 'Invalid return ID.');
    }

    await client.query('BEGIN');

    const branchId = await getUserBranch(client, req.user.sub);

    const refundResult = await client.query(
      `SELECT f.*
       FROM refunds f
       JOIN sales_returns r ON r.id = f.return_id
       WHERE f.return_id = $1
         AND r.branch_id = $2
       FOR UPDATE OF f`,
      [returnId, branchId]
    );

    if (!refundResult.rows.length) {
      throw new HttpError(404, 'Refund record not found.');
    }

    const pendingRefunds = refundResult.rows.filter(
      refund => refund.status === 'pending'
    );

    if (pendingRefunds.length !== 1 || refundResult.rows.length !== 1) {
      throw new HttpError(
        400,
        'This return does not have exactly one pending refund.'
      );
    }

    const refund = pendingRefunds[0];

    const updated = await client.query(
      `UPDATE refunds
       SET status = 'completed',
           provider_reference = $1,
           note = COALESCE($2, note),
           processed_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [
        providerReference || null,
        note || null,
        refund.id
      ]
    );

    await client.query('COMMIT');

    res.json({
      success: true,
      message: 'Refund marked as completed.',
      refund: updated.rows[0]
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
}

module.exports = {
  searchSalesForReturn,
  getSaleForReturn,
  getReturns,
  getReturnById,
  createReturn,
  completeRefund
};