
const { randomUUID } = require('crypto');
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

async function getUserBranch(client, userId) {
    const result = await client.query(
        `SELECT branch_id
         FROM users
         WHERE id = $1 AND is_active = TRUE`,
        [userId]
    );

    if (!result.rows.length || !result.rows[0].branch_id) {
        throw new HttpError(403, 'Your account is not assigned to a branch.');
    }

    return result.rows[0].branch_id;
}

function makeAdjustmentNumber() {
    const date = new Date();
    const timestamp = date.toISOString()
        .replace(/[-:TZ.]/g, '')
        .slice(0, 14);

    return `ADJ-${timestamp}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

function validateItems(items) {
    if (!Array.isArray(items) || items.length === 0) {
        throw new HttpError(400, 'At least one product is required.');
    }

    const seen = new Set();

    for (const item of items) {
        const productId = String(item.productId || '');
        const quantity = Number(item.countedQuantity);

        if (!productId) {
            throw new HttpError(400, 'Every item must have a product ID.');
        }

        if (seen.has(productId)) {
            throw new HttpError(400, 'Duplicate products are not allowed.');
        }

        seen.add(productId);

        if (!Number.isFinite(quantity) || quantity < 0) {
            throw new HttpError(400, 'Counted quantities must be valid non-negative numbers.');
        }

        if (!/^\d+(\.\d{1,3})?$/.test(String(item.countedQuantity))) {
            throw new HttpError(400, 'Quantities may have a maximum of three decimal places.');
        }
    }
}

// Create a stocktaking draft
async function createAdjustment(req, res, next) {
    const client = await pool.connect();

    try {
        const { items, reason } = req.body;

        validateItems(items);

        if (!reason || !String(reason).trim()) {
            throw new HttpError(400, 'An adjustment reason is required.');
        }

        await client.query('BEGIN');

        const branchId = await getUserBranch(client, req.user.sub);

        const adjustmentId = randomUUID();
        const adjustmentNo = makeAdjustmentNumber();

        await client.query(
            `INSERT INTO inventory_adjustments
             (id, branch_id, adjustment_no, created_by, reason)
             VALUES ($1, $2, $3, $4, $5)`,
            [
                adjustmentId,
                branchId,
                adjustmentNo,
                req.user.sub,
                String(reason).trim()
            ]
        );

        for (const item of items) {
            const product = await client.query(
                `SELECT id
                 FROM products
                 WHERE id = $1
                 FOR SHARE`,
                [item.productId]
            );

            if (!product.rows.length) {
                throw new HttpError(404, `Product ${item.productId} was not found.`);
            }

            const stock = await client.query(
                `SELECT quantity
                 FROM stock_balances
                 WHERE branch_id = $1 AND product_id = $2
                 FOR UPDATE`,
                [branchId, item.productId]
            );

            if (stock.rows.length !== 1) {
                throw new HttpError(
                    409,
                    'A product must have exactly one stock balance record before stocktaking.'
                );
            }

            await client.query(
                `INSERT INTO inventory_adjustment_items
                 (adjustment_id, product_id, system_quantity, counted_quantity, note)
                 VALUES ($1, $2, $3, $4, $5)`,
                [
                    adjustmentId,
                    item.productId,
                    stock.rows[0].quantity,
                    item.countedQuantity,
                    item.note ? String(item.note).trim() : null
                ]
            );
        }

        await client.query('COMMIT');

        res.status(201).json({
            success: true,
            message: 'Stocktaking draft created successfully.',
            adjustment: {
                id: adjustmentId,
                adjustmentNo,
                status: 'draft'
            }
        });
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        next(error);
    } finally {
        client.release();
    }
}

// List stocktaking records
async function getAdjustments(req, res, next) {
    try {
        const branchResult = await pool.query(
            `SELECT branch_id
             FROM users
             WHERE id = $1 AND is_active = TRUE`,
            [req.user.sub]
        );

        if (!branchResult.rows.length || !branchResult.rows[0].branch_id) {
            throw new HttpError(403, 'Your account is not assigned to a branch.');
        }

        const result = await pool.query(
            `SELECT
                a.id,
                a.adjustment_no,
                a.reason,
                a.status,
                a.created_at,
                a.posted_at,
                creator.full_name AS created_by_name,
                poster.full_name AS posted_by_name,
                COUNT(i.id)::INTEGER AS item_count,
                COALESCE(SUM(i.difference), 0) AS total_difference
             FROM inventory_adjustments a
             LEFT JOIN users creator ON creator.id = a.created_by
             LEFT JOIN users poster ON poster.id = a.posted_by
             LEFT JOIN inventory_adjustment_items i
                ON i.adjustment_id = a.id
             WHERE a.branch_id = $1
             GROUP BY a.id, creator.full_name, poster.full_name
             ORDER BY a.created_at DESC`,
            [branchResult.rows[0].branch_id]
        );

        res.json({
            success: true,
            adjustments: result.rows
        });
    } catch (error) {
        next(error);
    }
}

// Get one adjustment and its items
async function getAdjustmentById(req, res, next) {
    try {
        const branchResult = await pool.query(
            `SELECT branch_id
             FROM users
             WHERE id = $1 AND is_active = TRUE`,
            [req.user.sub]
        );

        if (!branchResult.rows.length || !branchResult.rows[0].branch_id) {
            throw new HttpError(403, 'Your account is not assigned to a branch.');
        }

        const result = await pool.query(
            `SELECT
                a.*,
                creator.full_name AS created_by_name,
                poster.full_name AS posted_by_name
             FROM inventory_adjustments a
             LEFT JOIN users creator ON creator.id = a.created_by
             LEFT JOIN users poster ON poster.id = a.posted_by
             WHERE a.id = $1 AND a.branch_id = $2`,
            [req.params.id, branchResult.rows[0].branch_id]
        );

        if (!result.rows.length) {
            throw new HttpError(404, 'Stocktaking record not found.');
        }

        const items = await pool.query(
            `SELECT
                i.id,
                i.product_id,
                p.name AS product_name,
                p.sku,
                i.system_quantity,
                i.counted_quantity,
                i.difference,
                i.note
             FROM inventory_adjustment_items i
             JOIN products p ON p.id = i.product_id
             WHERE i.adjustment_id = $1
             ORDER BY p.name`,
            [req.params.id]
        );

        res.json({
            success: true,
            adjustment: result.rows[0],
            items: items.rows
        });
    } catch (error) {
        next(error);
    }
}

// Post a draft and update stock balances
async function postAdjustment(req, res, next) {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const branchId = await getUserBranch(client, req.user.sub);

        const adjustmentResult = await client.query(
            `SELECT *
             FROM inventory_adjustments
             WHERE id = $1 AND branch_id = $2
             FOR UPDATE`,
            [req.params.id, branchId]
        );

        if (!adjustmentResult.rows.length) {
            throw new HttpError(404, 'Stocktaking record not found.');
        }

        const adjustment = adjustmentResult.rows[0];

        if (adjustment.status !== 'draft') {
            throw new HttpError(409, 'Only draft stocktaking records can be posted.');
        }

        const itemsResult = await client.query(
            `SELECT *
             FROM inventory_adjustment_items
             WHERE adjustment_id = $1
             ORDER BY product_id`,
            [adjustment.id]
        );

        if (!itemsResult.rows.length) {
            throw new HttpError(400, 'This stocktaking record has no items.');
        }

        for (const item of itemsResult.rows) {
            const stockResult = await client.query(
                `SELECT id, quantity
                 FROM stock_balances
                 WHERE branch_id = $1 AND product_id = $2
                 FOR UPDATE`,
                [branchId, item.product_id]
            );

            if (stockResult.rows.length !== 1) {
                throw new HttpError(
                    409,
                    'A product must have exactly one stock balance record before posting.'
                );
            }

            const currentQuantity = Number(stockResult.rows[0].quantity);
            const recordedQuantity = Number(item.system_quantity);

            if (Math.abs(currentQuantity - recordedQuantity) > 0.0005) {
                throw new HttpError(
                    409,
                    'Stock has changed since the count was started. Create a new stocktaking record.'
                );
            }

            const countedQuantity = Number(item.counted_quantity);
            const difference = countedQuantity - currentQuantity;

            if (difference !== 0) {
                await client.query(
                    `UPDATE stock_balances
                     SET quantity = $1,
                         updated_at = NOW()
                     WHERE id = $2`,
                    [countedQuantity, stockResult.rows[0].id]
                );

                await client.query(
                    `INSERT INTO stock_movements
                     (branch_id, product_id, user_id, movement_type,
                      quantity_change, reference_type, reference_id, note)
                     VALUES ($1, $2, $3, 'adjustment', $4,
                             'inventory_adjustment', $5, $6)`,
                    [
                        branchId,
                        item.product_id,
                        req.user.sub,
                        difference,
                        adjustment.id,
                        adjustment.reason
                    ]
                );
            }
        }

        await client.query(
            `UPDATE inventory_adjustments
             SET status = 'posted',
                 posted_by = $1,
                 posted_at = NOW(),
                 updated_at = NOW()
             WHERE id = $2`,
            [req.user.sub, adjustment.id]
        );

        await client.query('COMMIT');

        res.json({
            success: true,
            message: 'Stocktaking adjustment posted successfully. Stock balances have been updated.'
        });
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        next(error);
    } finally {
        client.release();
    }
}

// Cancel a draft
async function cancelAdjustment(req, res, next) {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        const branchId = await getUserBranch(client, req.user.sub);

        const result = await client.query(
            `UPDATE inventory_adjustments
             SET status = 'cancelled',
                 updated_at = NOW()
             WHERE id = $1
               AND branch_id = $2
               AND status = 'draft'
             RETURNING id, adjustment_no, status`,
            [req.params.id, branchId]
        );

        if (!result.rows.length) {
            throw new HttpError(
                404,
                'Draft stocktaking record not found or it has already been processed.'
            );
        }

        await client.query('COMMIT');

        res.json({
            success: true,
            message: 'Stocktaking draft cancelled.',
            adjustment: result.rows[0]
        });
    } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        next(error);
    } finally {
        client.release();
    }
}

module.exports = {
    createAdjustment,
    getAdjustments,
    getAdjustmentById,
    postAdjustment,
    cancelAdjustment
};
