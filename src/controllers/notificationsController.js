const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

async function getNotifications(req, res, next) {
    try {
        const userId = req.user.sub;

        const result = await pool.query(
            `SELECT
                n.id,
                n.title,
                n.message,
                n.type,
                n.reference_type,
                n.reference_id,
                n.created_at,
                CASE
                    WHEN n.user_id IS NULL THEN
                        EXISTS (
                            SELECT 1
                            FROM notification_reads nr
                            WHERE nr.notification_id = n.id
                              AND nr.user_id = $1
                        )
                    ELSE n.is_read
                END AS is_read
             FROM notifications n
             WHERE n.user_id = $1 OR n.user_id IS NULL
             ORDER BY n.created_at DESC
             LIMIT 100`,
            [userId]
        );

        res.json({
            success: true,
            notifications: result.rows
        });
    } catch (error) {
        next(error);
    }
}

async function getUnreadCount(req, res, next) {
    try {
        const userId = req.user.sub;

        const result = await pool.query(
            `SELECT COUNT(*)::int AS unread_count
             FROM notifications n
             WHERE (n.user_id = $1 OR n.user_id IS NULL)
               AND (
                   (n.user_id = $1 AND n.is_read = FALSE)
                   OR
                   (
                       n.user_id IS NULL
                       AND NOT EXISTS (
                           SELECT 1
                           FROM notification_reads nr
                           WHERE nr.notification_id = n.id
                             AND nr.user_id = $1
                       )
                   )
               )`,
            [userId]
        );

        res.json({
            success: true,
            unread_count: result.rows[0].unread_count
        });
    } catch (error) {
        next(error);
    }
}

async function createNotification(req, res, next) {
    try {
        const {
            user_id,
            title,
            message,
            type = 'info',
            reference_type = null,
            reference_id = null
        } = req.body;

        if (
            typeof title !== 'string' ||
            !title.trim() ||
            typeof message !== 'string' ||
            !message.trim()
        ) {
            throw new HttpError(400, 'Title and message are required.');
        }

        const allowedTypes = [
            'info', 'success', 'warning',
            'error', 'low_stock', 'payment'
        ];

        if (!allowedTypes.includes(type)) {
            throw new HttpError(400, 'Invalid notification type.');
        }

        if (user_id !== undefined && user_id !== null) {
            const target = await pool.query(
                'SELECT id FROM users WHERE id = $1 AND is_active = TRUE',
                [user_id]
            );

            if (!target.rowCount) {
                throw new HttpError(404, 'Target staff account not found or inactive.');
            }
        }

        const result = await pool.query(
            `INSERT INTO notifications (
                user_id, title, message, type,
                reference_type, reference_id
             )
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING *`,
            [
                user_id || null,
                title.trim(),
                message.trim(),
                type,
                reference_type,
                reference_id
            ]
        );

        res.status(201).json({
            success: true,
            message: 'Notification created successfully.',
            notification: result.rows[0]
        });
    } catch (error) {
        next(error);
    }
}

async function markAsRead(req, res, next) {
    try {
        const userId = req.user.sub;
        const { id } = req.params;

        const result = await pool.query(
            `SELECT id, user_id
             FROM notifications
             WHERE id = $1
               AND (user_id = $2 OR user_id IS NULL)`,
            [id, userId]
        );

        if (!result.rowCount) {
            throw new HttpError(404, 'Notification not found.');
        }

        const notification = result.rows[0];

        if (notification.user_id === null) {
            await pool.query(
                `INSERT INTO notification_reads (notification_id, user_id)
                 VALUES ($1, $2)
                 ON CONFLICT (notification_id, user_id)
                 DO NOTHING`,
                [id, userId]
            );
        } else {
            await pool.query(
                `UPDATE notifications
                 SET is_read = TRUE, read_at = NOW()
                 WHERE id = $1 AND user_id = $2`,
                [id, userId]
            );
        }

        res.json({
            success: true,
            message: 'Notification marked as read.'
        });
    } catch (error) {
        next(error);
    }
}

async function markAllAsRead(req, res, next) {
    const client = await pool.connect();

    try {
        const userId = req.user.sub;

        await client.query('BEGIN');

        await client.query(
            `UPDATE notifications
             SET is_read = TRUE, read_at = NOW()
             WHERE user_id = $1 AND is_read = FALSE`,
            [userId]
        );

        await client.query(
            `INSERT INTO notification_reads (notification_id, user_id)
             SELECT n.id, $1
             FROM notifications n
             WHERE n.user_id IS NULL
               AND NOT EXISTS (
                   SELECT 1
                   FROM notification_reads nr
                   WHERE nr.notification_id = n.id
                     AND nr.user_id = $1
               )
             ON CONFLICT (notification_id, user_id) DO NOTHING`,
            [userId]
        );

        await client.query('COMMIT');

        res.json({
            success: true,
            message: 'All notifications marked as read.'
        });
    } catch (error) {
        await client.query('ROLLBACK');
        next(error);
    } finally {
        client.release();
    }
}

async function deleteNotification(req, res, next) {
    try {
        const userId = req.user.sub;
        const { id } = req.params;

        // Staff may delete their own notifications, but not broadcasts.
        const result = await pool.query(
            `DELETE FROM notifications
             WHERE id = $1 AND user_id = $2
             RETURNING id`,
            [id, userId]
        );

        if (!result.rowCount) {
            throw new HttpError(
                404,
                'Personal notification not found. Broadcast notifications cannot be deleted by individual staff.'
            );
        }

        res.json({
            success: true,
            message: 'Notification deleted successfully.'
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getNotifications,
    getUnreadCount,
    createNotification,
    markAsRead,
    markAllAsRead,
    deleteNotification
};