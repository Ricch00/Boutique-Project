import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import accessControlService from '../services/accessControlService';

export default function AccessControl() {
  const [roles, setRoles] = useState([]);
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState('');

  useEffect(() => {
    let active = true;
    accessControlService.getRolePermissions()
      .then((data) => {
        if (!active) return;
        setRoles(data.roles || []);
        setPermissions(data.permissions || []);
      })
      .catch((error) => {
        if (active) {
          toast.error(
            error.response?.data?.message || 'Unable to load role permissions.'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function updatePermission(role, permission, granted) {
    const updateKey = `${role.id}:${permission.key}`;
    setSavingKey(updateKey);
    try {
      await accessControlService.updateRolePermission(
        role.id,
        permission.key,
        granted
      );
      setRoles((current) => current.map((item) => (
        item.id === role.id
          ? {
              ...item,
              permissions: { ...item.permissions, [permission.key]: granted }
            }
          : item
      )));
      toast.success(`${role.name} permissions updated.`);
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Unable to update this permission.'
      );
    } finally {
      setSavingKey('');
    }
  }

  return (
    <div className="admin-security-page">
      <header className="admin-security-heading">
        <div>
          <h1>Access Control</h1>
          <p>Grant or revoke module permissions for each staff role.</p>
        </div>
      </header>

      <section className="admin-security-card">
        {loading ? (
          <p>Loading role permissions...</p>
        ) : (
          <div className="admin-security-table-wrap">
            <table className="admin-security-table">
              <thead>
                <tr>
                  <th>Permission</th>
                  {roles.map((role) => <th key={role.id}>{role.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {permissions.map((permission) => (
                  <tr key={permission.key}>
                    <th>
                      <span>{permission.label}</span>
                      <small>{permission.key}</small>
                    </th>
                    {roles.map((role) => {
                      const updateKey = `${role.id}:${permission.key}`;
                      return (
                        <td key={role.id}>
                          <input
                            type="checkbox"
                            aria-label={`${permission.label} for ${role.name}`}
                            checked={Boolean(role.permissions[permission.key])}
                            disabled={role.name === 'admin' || savingKey === updateKey}
                            onChange={(event) => updatePermission(
                              role,
                              permission,
                              event.target.checked
                            )}
                          />
                        </td>
                      );
                    })}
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
