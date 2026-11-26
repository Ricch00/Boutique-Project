import { useEffect, useState } from 'react';
import staffService from '../services/staffService';
import securityService from '../services/securityService';

const roles = ['admin', 'manager', 'cashier', 'inventory'];

export default function StaffManagement() {
    const [staff, setStaff] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [editingId, setEditingId] = useState(null);

    const emptyForm = {
        full_name: '',
        email: '',
        password: '',
        role: 'cashier'
    };

    const [form, setForm] = useState(emptyForm);

    const loadStaff = async () => {
        try {
            setLoading(true);
            setError('');

            const response = await staffService.getAll();

            setStaff(
                Array.isArray(response)
                    ? response
                    : response.staff || response.data || []
            );
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to load staff.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let ignore = false;

        staffService.getAll()
            .then((response) => {
                if (ignore) return;
                setStaff(
                    Array.isArray(response)
                        ? response
                        : response.staff || response.data || []
                );
            })
            .catch((err) => {
                if (!ignore) {
                    setError(err.response?.data?.message || 'Unable to load staff.');
                }
            })
            .finally(() => {
                if (!ignore) setLoading(false);
            });

        return () => {
            ignore = true;
        };
    }, []);

    const handleChange = (e) => {
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            setSaving(true);
            setError('');

            const payload = {
                fullName: form.full_name.trim(),
                email: form.email.trim(),
                role: form.role
            };

            if (!editingId) {
                payload.password = form.password;
                await staffService.create(payload);
            } else {
                await staffService.update(editingId, payload);
            }

            setForm(emptyForm);
            setEditingId(null);
            await loadStaff();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to save staff member.');
        } finally {
            setSaving(false);
        }
    };

    const handleEdit = (member) => {
        setEditingId(member.id);

        setForm({
            full_name: member.full_name || '',
            email: member.email || '',
            password: '',
            role: member.role || member.role_name || 'cashier'
        });

        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleStatus = async (member) => {
        const nextStatus = !member.is_active;

        if (!window.confirm(
            `${nextStatus ? 'Activate' : 'Deactivate'} ${member.full_name}?`
        )) return;

        try {
            await staffService.updateStatus(member.id, nextStatus);
            await loadStaff();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to update staff status.');
        }
    };

    const handleSecurityReset = async (member) => {
        if (!window.confirm(
            `Reset MFA and any login lockout for ${member.full_name}?`
        )) return;

        try {
            await securityService.resetStaffSecurity(member.id);
            await loadStaff();
        } catch (err) {
            setError(err.response?.data?.message || 'Unable to reset staff security.');
        }
    };

    const cancelEdit = () => {
        setEditingId(null);
        setForm(emptyForm);
    };

    return (
        <div style={styles.page}>
            <div style={styles.header}>
                <div>
                    <h1 style={styles.heading}>Staff Management</h1>
                    <p style={styles.muted}>Manage employee accounts and access roles.</p>
                </div>
                <div style={styles.stat}>
                    <strong>{staff.length}</strong>
                    <span>Total Staff</span>
                </div>
            </div>

            {error && <div style={styles.error}>{error}</div>}

            <section style={styles.card}>
                <h2>{editingId ? 'Update Staff Member' : 'Add New Staff Member'}</h2>

                <form onSubmit={handleSubmit} style={styles.form}>
                    <label style={styles.field}>
                        Full Name
                        <input
                            name="full_name"
                            value={form.full_name}
                            onChange={handleChange}
                            required
                            placeholder="Enter full name"
                        />
                    </label>

                    <label style={styles.field}>
                        Email Address
                        <input
                            type="email"
                            name="email"
                            value={form.email}
                            onChange={handleChange}
                            required
                            placeholder="employee@example.com"
                        />
                    </label>

                    {!editingId && (
                        <label style={styles.field}>
                            Temporary Password
                            <input
                                type="password"
                                name="password"
                                value={form.password}
                                onChange={handleChange}
                                required
                                minLength={12}
                                maxLength={128}
                                placeholder="12+ chars, upper/lowercase, number and symbol"
                            />
                        </label>
                    )}

                    <label style={styles.field}>
                        Role
                        <select name="role" value={form.role} onChange={handleChange}>
                            {roles.map(role => (
                                <option key={role} value={role}>
                                    {role.charAt(0).toUpperCase() + role.slice(1)}
                                </option>
                            ))}
                        </select>
                    </label>

                    <div style={styles.actions}>
                        <button disabled={saving} style={styles.primary}>
                            {saving ? 'Saving...' : editingId ? 'Update Staff' : 'Create Staff'}
                        </button>

                        {editingId && (
                            <button type="button" onClick={cancelEdit} style={styles.secondary}>
                                Cancel
                            </button>
                        )}
                    </div>
                </form>
            </section>

            <section style={styles.card}>
                <h2>Staff Accounts</h2>

                {loading ? (
                    <p>Loading staff accounts...</p>
                ) : staff.length === 0 ? (
                    <p>No staff accounts found.</p>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={styles.table}>
                            <thead>
                                <tr>
                                    <th>Name</th>
                                    <th>Email</th>
                                    <th>Role</th>
                                    <th>Status</th>
                                    <th>Security</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>

                            <tbody>
                                {staff.map(member => (
                                    <tr key={member.id}>
                                        <td>{member.full_name}</td>
                                        <td>{member.email}</td>
                                        <td>
                                            <span
                                                className="staff-role-badge"
                                                aria-label={`Role: ${member.role || member.role_name || 'Unassigned'}`}
                                            >
                                                {member.role || member.role_name || 'Unassigned'}
                                            </span>
                                        </td>
                                        <td>
                                            <span style={{
                                                ...styles.status,
                                                background: member.is_active ? '#dcfce7' : '#fee2e2',
                                                color: member.is_active ? '#166534' : '#991b1b'
                                            }}>
                                                {member.is_active ? 'Active' : 'Inactive'}
                                            </span>
                                        </td>
                                        <td>
                                            {member.mfa_enabled ? 'MFA enabled' : 'MFA off'}
                                            {member.locked_until &&
                                                new Date(member.locked_until) > new Date()
                                                ? ' - Locked'
                                                : ''}
                                        </td>
                                        <td>
                                            <button
                                                onClick={() => handleEdit(member)}
                                                style={styles.smallButton}
                                            >
                                                Edit
                                            </button>

                                            <button
                                                onClick={() => handleStatus(member)}
                                                style={styles.smallButton}
                                            >
                                                {member.is_active ? 'Deactivate' : 'Activate'}
                                            </button>
                                            {(member.mfa_enabled || member.locked_until) && (
                                                <button
                                                    onClick={() => handleSecurityReset(member)}
                                                    style={styles.smallButton}
                                                >
                                                    Reset security
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
}

const styles = {
    page: { padding: 24, color: '#1f2937' },
    header: {
        display: 'flex', justifyContent: 'space-between',
        alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 16
    },
    heading: { margin: 0, fontSize: 26 },
    muted: { color: '#6b7280', marginTop: 6 },
    stat: {
        background: '#fff', padding: '14px 24px',
        borderRadius: 10, display: 'flex', flexDirection: 'column',
        boxShadow: '0 1px 4px #00000012'
    },
    card: {
        background: '#fff', padding: 22, borderRadius: 12,
        marginBottom: 24, boxShadow: '0 1px 4px #00000012'
    },
    form: {
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))',
        gap: 16
    },
    field: { display: 'flex', flexDirection: 'column', gap: 7, fontSize: 14 },
    actions: { display: 'flex', gap: 10, alignItems: 'end' },
    primary: {
        background: '#2563eb', color: '#fff', border: 0,
        padding: '11px 18px', borderRadius: 7, cursor: 'pointer'
    },
    secondary: {
        background: '#e5e7eb', border: 0,
        padding: '11px 18px', borderRadius: 7, cursor: 'pointer'
    },
    error: {
        background: '#fee2e2', color: '#991b1b',
        padding: 12, borderRadius: 8, marginBottom: 16
    },
    table: { width: '100%', borderCollapse: 'collapse', textAlign: 'left' },
    status: { padding: '5px 10px', borderRadius: 20, fontSize: 12 },
    smallButton: {
        marginRight: 6, marginBottom: 4, padding: '7px 10px',
        border: '1px solid #ddd', borderRadius: 6,
        background: '#fff', cursor: 'pointer'
    }
};