
const { randomUUID } = require('crypto');
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

const CASH_PAYMENT_METHOD_ID = 1;

function toCents(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return NaN;
  return Math.round(number * 100);
}

function toMoney(cents) {
  return (cents / 100).toFixed(2);
}

function makeReceiptNumber() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `BP-${date}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

// GET /api/sales/products?search=
async function searchProducts(req, res, next) {
  try {
    const userId = req.user.sub;
    const search = String(req.query.search || '').trim();

    const branchResult = await pool.query(
      `SELECT branch_id
       FROM users
       WHERE id = $1 AND is_active = TRUE`,
      [userId]
    );

    if (!branchResult.rowCount || !branchResult.rows[0].branch_id) {
      throw new HttpError(403, 'Your account is not assigned to a branch.');
    }

    const branchId = branchResult.rows[0].branch_id;

    const result = await pool.query(
      `SELECT
         p.id,
         p.sku,
         p.barcode,
         p.name,
         p.selling_price,
         p.unit,
         COALESCE(sb.quantity, 0) AS quantity
       FROM products p
       LEFT JOIN stock_balances sb
         ON sb.product_id = p.id AND sb.branch_id = $1
       WHERE p.is_active = TRUE
         AND (
           $2 = ''
           OR p.name ILIKE '%' || $2 || '%'
           OR p.sku ILIKE '%' || $2 || '%'
           OR p.barcode ILIKE '%' || $2 || '%'
         )
       ORDER BY p.name
       LIMIT 50`,
      [branchId, search]
    );

    res.json({
      success: true,
      products: result.rows
    });
  } catch (error) {
    next(error);
  }
}

// POST /api/sales/checkout
async function checkout(req, res, next) {
  const client = await pool.connect();

  try {
    const userId = req.user.sub;
    const {
      items,
      discountAmount = 0,
      cashReceived,
      paymentMethodId,
      customerId
    } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      throw new HttpError(400, 'Add at least one product to the cart.');
    }

    if (items.length > 100) {
      throw new HttpError(400, 'A sale cannot contain more than 100 cart lines.');
    }

    const discountCents = toCents(discountAmount);

    if (!Number.isSafeInteger(discountCents) || discountCents < 0) {
      throw new HttpError(400, 'Enter a valid discount amount.');
    }

    // Only verified cash checkout is enabled in this first implementation.
    // Electronic payment must not be marked paid using an unverified reference.
    if (Number(paymentMethodId) !== CASH_PAYMENT_METHOD_ID) {
      throw new HttpError(
        400,
        'Electronic payments are not enabled for checkout yet. Use cash until payment verification is configured.'
      );
    }
    await client.query('BEGIN');

    const cashierResult = await client.query(
      `SELECT id, branch_id
       FROM users
       WHERE id = $1 AND is_active = TRUE
       FOR SHARE`,
      [userId]
    );

    if (!cashierResult.rowCount || !cashierResult.rows[0].branch_id) {
      throw new HttpError(403, 'Your account is not assigned to an active branch.');
    }

    const cashier = cashierResult.rows[0];
    const branchId = cashier.branch_id;

    // Merge duplicate product lines before checking stock.
    const quantities = new Map();

    for (const item of items) {
      const productId = String(item.productId || '');
      const quantity = Number(item.quantity);

      if (!/^[0-9a-f-]{36}$/i.test(productId)) {
        throw new HttpError(400, 'One of the cart products has an invalid ID.');
      }

      if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 100000) {
        throw new HttpError(400, 'Every product must have a valid quantity greater than zero.');
      }

      const merged = (quantities.get(productId) || 0) + quantity;

      if (!Number.isFinite(merged) || merged > 100000) {
        throw new HttpError(400, 'A product quantity is too large.');
      }

      quantities.set(productId, merged);
    }

    const productIds = [...quantities.keys()].sort();

    // Lock product rows in a consistent order to reduce deadlock risk.
    const productResult = await client.query(
      `SELECT id, sku, name, cost_price, selling_price, unit
       FROM products
       WHERE id = ANY($1::uuid[]) AND is_active = TRUE
       ORDER BY id
       FOR SHARE`,
      [productIds]
    );

    if (productResult.rowCount !== productIds.length) {
      throw new HttpError(400, 'One or more products are unavailable or inactive.');
    }

    const productsById = new Map(
      productResult.rows.map((product) => [product.id, product])
    );

    const stockResult = await client.query(
      `SELECT product_id, quantity
       FROM stock_balances
       WHERE branch_id = $1
         AND product_id = ANY($2::uuid[])
       ORDER BY product_id
       FOR UPDATE`,
      [branchId, productIds]
    );

    const stockByProduct = new Map(
      stockResult.rows.map((stock) => [stock.product_id, Number(stock.quantity)])
    );
    let validatedCustomerId = null;

    if (customerId) {
      if (!/^[0-9a-f-]{36}$/i.test(String(customerId))) {
        throw new HttpError(400, 'Invalid customer ID.');
      }

      const customerResult = await client.query(
        `SELECT id
         FROM customers
         WHERE id = $1`,
        [customerId]
      );

      if (!customerResult.rowCount) {
        throw new HttpError(400, 'Selected customer does not exist.');
      }

      validatedCustomerId = customerResult.rows[0].id;
    }

    const saleLines = [];
    let subtotalCents = 0;

    for (const productId of productIds) {
      const product = productsById.get(productId);
      const quantity = quantities.get(productId);
      const available = stockByProduct.get(productId);

      if (available === undefined) {
        throw new HttpError(409, `Stock record is missing for ${product.name}.`);
      }

      if (available < quantity) {
        throw new HttpError(
          409,
          `Insufficient stock for ${product.name}. Available: ${available}.`
        );
      }

      const unitPriceCents = toCents(product.selling_price);
      const unitCostCents = toCents(product.cost_price);
      const lineTotalCents = Math.round(quantity * unitPriceCents);

      if (
        !Number.isSafeInteger(unitPriceCents) ||
        !Number.isSafeInteger(unitCostCents) ||
        !Number.isSafeInteger(lineTotalCents) ||
        unitPriceCents < 0 ||
        unitCostCents < 0
      ) {
        throw new HttpError(400, `Invalid price configuration for ${product.name}.`);
      }

      subtotalCents += lineTotalCents;

      saleLines.push({
        productId,
        productName: product.name,
        sku: product.sku,
        quantity,
        unitPriceCents,
        unitCostCents,
        lineTotalCents
      });
    }

    if (discountCents > subtotalCents) {
      throw new HttpError(400, 'Discount cannot exceed the sale subtotal.');
    }

    const totalCents = subtotalCents - discountCents;

    if (totalCents <= 0) {
      throw new HttpError(400, 'Sale total must be greater than zero.');
    }

    const receivedCents =
      cashReceived === undefined || cashReceived === null
        ? totalCents
        : toCents(cashReceived);

    if (!Number.isSafeInteger(receivedCents) || receivedCents < totalCents) {
      throw new HttpError(400, 'Cash received must be equal to or greater than the sale total.');
    }

    // Confirm the payment method is still active.
    const paymentMethod = await client.query(
      `SELECT id FROM payment_methods
       WHERE id = $1 AND is_active = TRUE`,
      [CASH_PAYMENT_METHOD_ID]
    );

    if (!paymentMethod.rowCount) {
      throw new HttpError(400, 'Cash payment method is unavailable.');
    }

    // Create the sale.
    const receiptNo = makeReceiptNumber();

    const saleResult = await client.query(
      `INSERT INTO sales (
        branch_id,
        cashier_id,
        customer_id,
        receipt_no,
        status,
        subtotal,
        discount_amount,
        tax_amount,
        total_amount,
        cash_received,
        currency
      )
      VALUES ($1, $2, $3, $4, 'completed', $5, $6, 0, $7, $8, 'GHS')
      RETURNING id, receipt_no, subtotal, discount_amount,
                tax_amount, total_amount, cash_received, currency, created_at`,
      [
        branchId,
        userId,
        validatedCustomerId,
        receiptNo,
        toMoney(subtotalCents),
        toMoney(discountCents),
        toMoney(totalCents),
        toMoney(receivedCents)
      ]
    );

    const sale = saleResult.rows[0];

    // Save sale items and deduct stock.
    for (const item of saleLines) {
      await client.query(
        `INSERT INTO sale_items (
          sale_id,
          product_id,
          product_name,
          sku,
          quantity,
          unit_price,
          unit_cost,
          discount_amount,
          line_total
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, 0, $8)`,
        [
          sale.id,
          item.productId,
          item.productName,
          item.sku,
          item.quantity,
          toMoney(item.unitPriceCents),
          toMoney(item.unitCostCents),
          toMoney(item.lineTotalCents)
        ]
      );

      // Strict stock deduction.
      const stockUpdate = await client.query(
        `UPDATE stock_balances
         SET quantity = quantity - $1,
             updated_at = NOW()
         WHERE branch_id = $2
           AND product_id = $3
           AND quantity >= $1
         RETURNING quantity`,
        [item.quantity, branchId, item.productId]
      );

      if (!stockUpdate.rowCount) {
        throw new HttpError(
          409,
          `Stock changed during checkout for ${item.productName}. Please retry.`
        );
      }

      // Record the stock movement.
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
        VALUES ($1, $2, $3, 'sale', $4, 'sale', $5, $6)`,
        [
          branchId,
          item.productId,
          userId,
          -item.quantity,
          sale.id,
          `POS sale ${receiptNo}`
        ]
      );
    }

    // Record cash payment.
    await client.query(
      `INSERT INTO payments (
        sale_id,
        payment_method_id,
        amount,
        status,
        paid_at
      )
      VALUES ($1, $2, $3, 'successful', NOW())`,
      [sale.id, CASH_PAYMENT_METHOD_ID, toMoney(totalCents)]
    );

    await client.query('COMMIT');

    return res.status(201).json({
      success: true,
      message: 'Thank you for shopping with us! Your purchase was successful.',
      sale: {
        ...sale,
        items: saleLines.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          quantity: item.quantity,
          unitPrice: toMoney(item.unitPriceCents),
          lineTotal: toMoney(item.lineTotalCents)
        })),
        paymentMethod: 'Cash',
        amountPaid: toMoney(totalCents),
        cashReceived: toMoney(receivedCents),
        change: toMoney(receivedCents - totalCents)
      }
    });
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Sale rollback error:', rollbackError);
    }

    next(error);
  } finally {
    client.release();
  }
}

// GET /api/sales
async function getSales(req, res, next) {
  try {
    const userId = req.user.sub;
    const { page = 1, limit = 20, search = '' } = req.query;

    const pageNumber = Math.max(1, Number.parseInt(page, 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number.parseInt(limit, 10) || 20)
    );
    const offset = (pageNumber - 1) * pageSize;
    const searchTerm = String(search).trim();

    const cashierResult = await pool.query(
      `SELECT branch_id
       FROM users
       WHERE id = $1 AND is_active = TRUE`,
      [userId]
    );

    if (!cashierResult.rowCount || !cashierResult.rows[0].branch_id) {
      throw new HttpError(403, 'Your account is not assigned to a branch.');
    }

    const branchId = cashierResult.rows[0].branch_id;
    const cashierOnly = req.user.role === 'cashier';

    const result = await pool.query(
      `SELECT
         s.id,
         s.receipt_no,
         s.status,
         s.subtotal,
         s.discount_amount,
         s.tax_amount,
         s.total_amount,
         s.currency,
         s.created_at,
         u.full_name AS cashier_name
       FROM sales s
       JOIN users u ON u.id = s.cashier_id
       WHERE s.branch_id = $1
         AND (
           $2 = ''
           OR s.receipt_no ILIKE '%' || $2 || '%'
           OR u.full_name ILIKE '%' || $2 || '%'
         )
         AND (NOT $3::boolean OR s.cashier_id = $4)
       ORDER BY s.created_at DESC
       LIMIT $5 OFFSET $6`,
      [branchId, searchTerm, cashierOnly, userId, pageSize, offset]
    );

    const countResult = await pool.query(
      `SELECT COUNT(*)::int AS total
       FROM sales s
       JOIN users u ON u.id = s.cashier_id
       WHERE s.branch_id = $1
         AND (
           $2 = ''
           OR s.receipt_no ILIKE '%' || $2 || '%'
           OR u.full_name ILIKE '%' || $2 || '%'
         )
         AND (NOT $3::boolean OR s.cashier_id = $4)`,
      [branchId, searchTerm, cashierOnly, userId]
    );

    return res.json({
      success: true,
      sales: result.rows,
      pagination: {
        page: pageNumber,
        limit: pageSize,
        total: countResult.rows[0].total,
        totalPages: Math.ceil(countResult.rows[0].total / pageSize)
      }
    });
  } catch (error) {
    next(error);
  }
}

// GET /api/sales/:id
async function getSaleById(req, res, next) {
  try {
    const userId = req.user.sub;
    const saleId = req.params.id;

    if (!/^[0-9a-f-]{36}$/i.test(saleId)) {
      throw new HttpError(400, 'Invalid sale ID.');
    }

    const cashierResult = await pool.query(
      `SELECT branch_id
       FROM users
       WHERE id = $1 AND is_active = TRUE`,
      [userId]
    );

    if (!cashierResult.rowCount || !cashierResult.rows[0].branch_id) {
      throw new HttpError(403, 'Your account is not assigned to a branch.');
    }

    const branchId = cashierResult.rows[0].branch_id;
    const cashierOnly = req.user.role === 'cashier';

    const saleResult = await pool.query(
      `SELECT
         s.*,
         u.full_name AS cashier_name,
         c.full_name AS customer_name,
         c.phone AS customer_phone
       FROM sales s
       JOIN users u ON u.id = s.cashier_id
       LEFT JOIN customers c ON c.id = s.customer_id
       WHERE s.id = $1
         AND s.branch_id = $2
         AND (NOT $3::boolean OR s.cashier_id = $4)`,
      [saleId, branchId, cashierOnly, userId]
    );

    if (!saleResult.rowCount) {
      throw new HttpError(404, 'Sale not found.');
    }

    const [itemsResult, paymentsResult] = await Promise.all([
      pool.query(
        `SELECT
           product_id,
           product_name,
           sku,
           quantity,
           unit_price,
           discount_amount,
           line_total
         FROM sale_items
         WHERE sale_id = $1
         ORDER BY product_name`,
        [saleId]
      ),
      pool.query(
        `SELECT
           p.amount,
           p.status,
           p.provider_reference,
           p.paid_at,
           pm.name AS payment_method
         FROM payments p
         JOIN payment_methods pm ON pm.id = p.payment_method_id
         WHERE p.sale_id = $1
         ORDER BY p.created_at`,
        [saleId]
      )
    ]);

    return res.json({
      success: true,
      sale: {
        ...saleResult.rows[0],
        items: itemsResult.rows,
        payments: paymentsResult.rows
      }
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  searchProducts,
  checkout,
  getSales,
  getSaleById
};

