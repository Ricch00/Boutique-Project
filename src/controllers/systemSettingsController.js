const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');

// Allowed settings and their validation rules
const SETTINGS_RULES = {
    boutique_name: { type: 'string', category: 'business', max: 150 },
    boutique_phone: { type: 'string', category: 'business', max: 30 },
    boutique_email: { type: 'string', category: 'business', max: 255 },
    boutique_address: { type: 'string', category: 'business', max: 500 },

    currency: {
        type: 'enum',
        values: ['GHS'],
        category: 'financial'
    },
    tax_enabled: { type: 'boolean', category: 'financial' },
    tax_rate: {
        type: 'number',
        min: 0,
        max: 100,
        category: 'financial'
    },

    receipt_header: { type: 'string', category: 'receipt', max: 500 },
    receipt_footer: { type: 'string', category: 'receipt', max: 500 },
    receipt_paper_size: {
        type: 'enum',
        values: ['58mm', '80mm'],
        category: 'receipt'
    },

    low_stock_threshold: {
        type: 'number',
        min: 0,
        max: 1000000,
        category: 'inventory'
    },

    business_timezone: {
        type: 'enum',
        values: ['Africa/Accra'],
        category: 'regional'
    }
};

// Retrieve all settings
async function getSettings(req, res, next) {
    try {
        const result = await pool.query(
            `SELECT
                setting_key,
                setting_value,
                category,
                description,
                updated_at
             FROM system_settings
             ORDER BY category, setting_key`
        );

        const settings = {};

        result.rows.forEach(row => {
            settings[row.setting_key] = row.setting_value;
        });

        res.json({
            success: true,
            settings,
            records: result.rows
        });
    } catch (error) {
        next(error);
    }
}

// Update multiple settings
async function updateSettings(req, res, next) {
    const client = await pool.connect();

    try {
        const { settings } = req.body;

        if (
            !settings ||
            typeof settings !== 'object' ||
            Array.isArray(settings) ||
            Object.keys(settings).length === 0
        ) {
            throw new HttpError(400, 'Provide at least one setting to update.');
        }

        const entries = Object.entries(settings);

        if (entries.length > Object.keys(SETTINGS_RULES).length) {
            throw new HttpError(400, 'Too many settings supplied.');
        }

        await client.query('BEGIN');

        for (const [key, value] of entries) {
            const rule = SETTINGS_RULES[key];

            if (!rule) {
                throw new HttpError(400, `Setting "${key}" cannot be updated.`);
            }

            if (rule.type === 'string') {
                if (
                    typeof value !== 'string' ||
                    value.length > rule.max
                ) {
                    throw new HttpError(400, `Invalid value for ${key}.`);
                }
            }

            if (rule.type === 'boolean' && typeof value !== 'boolean') {
                throw new HttpError(400, `Invalid value for ${key}.`);
            }

            if (rule.type === 'number') {
                if (
                    typeof value !== 'number' ||
                    !Number.isFinite(value) ||
                    value < rule.min ||
                    value > rule.max
                ) {
                    throw new HttpError(400, `Invalid value for ${key}.`);
                }
            }

            if (
                rule.type === 'enum' &&
                !rule.values.includes(value)
            ) {
                throw new HttpError(400, `Invalid value for ${key}.`);
            }

            await client.query(
                `UPDATE system_settings
                 SET setting_value = $1::jsonb,
                     updated_by = $2,
                     updated_at = NOW()
                 WHERE setting_key = $3`,
                [JSON.stringify(value), req.user.sub, key]
            );
        }

        await client.query('COMMIT');

        res.json({
            success: true,
            message: 'System settings updated successfully.'
        });
    } catch (error) {
        await client.query('ROLLBACK');
        next(error);
    } finally {
        client.release();
    }
}

module.exports = {
    getSettings,
    updateSettings
};