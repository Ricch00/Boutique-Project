
const bcrypt = require('bcrypt');
const { pool } = require('../config/database');
const HttpError = require('../utils/httpError');
const { validatePassword } = require('../utils/passwordPolicy');

const ALLOWED_ROLES = ['admin', 'manager', 'cashier', 'inventory'];

async function getBranchId(userId) {
    const result = await pool.query(
        `SELECT branch_id
         FROM users
         WHERE id = $1 AND is_active = TRUE`,
        [userId]
    );

    if (!result.rows.length || !result.rows[0].branch_id) {
        throw new HttpError(403, 'Your account has no assigned branch.');
    }

    return result.rows[0].branch_id;
}

// List employees
async function getStaff(req, res, next) {
    try {
        const branchId = await getBranchId(req.user.sub);

        const result = await pool.query(
            `SELECT
                u.id,
                u.full_name,
                u.email,
                u.is_active,
                u.mfa_enabled,
                u.locked_until,
                u.last_login_at,
                u.created_at,
                r.name AS role
             FROM users u
             JOIN roles r ON r.id = u.role_id
             WHERE u.branch_id = $1
             ORDER BY u.created_at DESC`,
            [branchId]
        );

        res.json({
            success: true,
            staff: result.rows
        });
    } catch (error) {
        next(error);
    }
}

// Register employee
async function createStaff(req, res, next) {
    try {
        const { fullName, email, password, role } = req.body;

        if (!fullName || !email || !password || !role) {
            throw new HttpError(400, 'All staff registration fields are required.');
        }

        if (String(fullName).trim().length < 2) {
            throw new HttpError(400, 'Enter a valid employee name.');
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
            throw new HttpError(400, 'Enter a valid email address.');
        }

        if (!validatePassword(password)) {
            throw new HttpError(
                400,
                'Use 12 to 128 characters with uppercase and lowercase letters, a number, and a symbol.'
            );
        }

        const normalizedEmail = String(email).trim().toLowerCase();
        const normalizedRole = String(role).trim().toLowerCase();

        if (!ALLOWED_ROLES.includes(normalizedRole)) {
            throw new HttpError(400, 'Invalid staff role.');
        }

        const branchId = await getBranchId(req.user.sub);

        const roleResult = await pool.query(
            `SELECT id, name FROM roles WHERE LOWER(name) = $1`,
            [normalizedRole]
        );

        if (!roleResult.rows.length) {
            throw new HttpError(400, 'Selected role does not exist.');
        }

        const existing = await pool.query(
            `SELECT id FROM users WHERE LOWER(email) = $1`,
            [normalizedEmail]
        );

        if (existing.rows.length) {
            throw new HttpError(409, 'An account with this email already exists.');
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const result = await pool.query(
            `INSERT INTO users
                (branch_id, role_id, full_name, email, password_hash, is_active)
             VALUES ($1, $2, $3, $4, $5, TRUE)
             RETURNING id, full_name, email, is_active, created_at`,
            [
                branchId,
                roleResult.rows[0].id,
                String(fullName).trim(),
                normalizedEmail,
                passwordHash
            ]
        );

        res.status(201).json({
            success: true,
            message: 'Employee account created successfully.',
            staff: {
                ...result.rows[0],
                role: roleResult.rows[0].name
            }
        });
    } catch (error) {
        next(error);
    }
}

// Update employee details and role
async function updateStaff(req, res, next) {
    try {
        const { fullName, email, role } = req.body;
        const staffId = req.params.id;
        const branchId = await getBranchId(req.user.sub);

        if (staffId === req.user.sub && role &&
            String(role).toLowerCase() !== 'admin') {
            throw new HttpError(400, 'You cannot change your own administrator role.');
        }

        const staff = await pool.query(
            `SELECT id FROM users
             WHERE id = $1 AND branch_id = $2`,
            [staffId, branchId]
        );

        if (!staff.rows.length) {
            throw new HttpError(404, 'Employee not found.');
        }

        const updates = [];
        const values = [];
        let index = 1;

        if (fullName !== undefined) {
            if (!String(fullName).trim()) {
                throw new HttpError(400, 'Employee name cannot be empty.');
            }
            updates.push(`full_name = $${index++}`);
            values.push(String(fullName).trim());
        }

        if (email !== undefined) {
            const normalizedEmail = String(email).trim().toLowerCase();

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
                throw new HttpError(400, 'Enter a valid email address.');
            }

            const duplicate = await pool.query(
                `SELECT id FROM users
                 WHERE LOWER(email) = $1 AND id <> $2`,
                [normalizedEmail, staffId]
            );

            if (duplicate.rows.length) {
                throw new HttpError(409, 'That email is already assigned to another account.');
            }

            updates.push(`email = $${index++}`);
            values.push(normalizedEmail);
        }

        if (role !== undefined) {
            const normalizedRole = String(role).trim().toLowerCase();

            if (!ALLOWED_ROLES.includes(normalizedRole)) {
                throw new HttpError(400, 'Invalid staff role.');
            }

            const roleResult = await pool.query(
                `SELECT id FROM roles WHERE LOWER(name) = $1`,
                [normalizedRole]
            );

            if (!roleResult.rows.length) {
                throw new HttpError(400, 'Selected role does not exist.');
            }

            updates.push(`role_id = $${index++}`);
            values.push(roleResult.rows[0].id);
        }

        if (!updates.length) {
            throw new HttpError(400, 'No employee information was provided.');
        }

        updates.push('updated_at = NOW()');

        values.push(staffId, branchId);

        const result = await pool.query(
            `UPDATE users
             SET ${updates.join(', ')}
             WHERE id = $${index++} AND branch_id = $${index}
             RETURNING id, full_name, email, is_active, updated_at`,
            values
        );

        res.json({
            success: true,
            message: 'Employee information updated successfully.',
            staff: result.rows[0]
        });
    } catch (error) {
        next(error);
    }
}

// Activate or deactivate an employee
async function updateStaffStatus(req, res, next) {
    try {
        const { isActive } = req.body;
        const staffId = req.params.id;

        if (typeof isActive !== 'boolean') {
            throw new HttpError(400, 'A valid account status is required.');
        }

        if (staffId === req.user.sub && !isActive) {
            throw new HttpError(400, 'You cannot deactivate your own account.');
        }

        const branchId = await getBranchId(req.user.sub);

        const result = await pool.query(
            `UPDATE users
             SET is_active = $1,
                 updated_at = NOW()
             WHERE id = $2 AND branch_id = $3
             RETURNING id, full_name, email, is_active`,
            [isActive, staffId, branchId]
        );

        if (!result.rows.length) {
            throw new HttpError(404, 'Employee not found.');
        }

        res.json({
            success: true,
            message: `Employee account ${isActive ? 'activated' : 'deactivated'} successfully.`,
            staff: result.rows[0]
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getStaff,
    createStaff,
    updateStaff,
    updateStaffStatus
};
