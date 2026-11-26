import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import toast from 'react-hot-toast';
import auditLogsService from '../services/auditLogsService';

const formatDate = (value) => new Date(value).toLocaleString('en-GH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Accra'
});

export default function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [search, setSearch] = useState('');
  const [resourceType, setResourceType] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    auditLogsService.getLogs({ page, limit: 25, search, resourceType })
      .then((data) => {
        if (!active) return;
        setLogs(data.logs || []);
        setPagination(data.pagination || null);
      })
      .catch((error) => {
        if (active) {
          toast.error(error.response?.data?.message || 'Unable to load audit logs.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, resourceType, search]);

  return (
    <div className="admin-security-page">
      <header className="admin-security-heading">
        <div>
          <h1>Audit Logs</h1>
          <p>Append-only history for staff, settings, and sales changes.</p>
        </div>
      </header>

      <div className="audit-log-filters no-print">
        <label>
          <Search size={18} />
          <input
            type="search"
            value={search}
            placeholder="Search actor, event, or record..."
            onChange={(event) => {
              setLoading(true);
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <select
          value={resourceType}
          onChange={(event) => {
            setLoading(true);
            setResourceType(event.target.value);
            setPage(1);
          }}
        >
          <option value="">All event types</option>
          <option value="staff">Staff</option>
          <option value="settings">Settings and security</option>
          <option value="sales">Sales and returns</option>
        </select>
      </div>

      <section className="admin-security-card admin-security-table-wrap">
        {loading ? (
          <p>Loading audit events...</p>
        ) : logs.length === 0 ? (
          <p>No audit events match this filter.</p>
        ) : (
          <table className="admin-security-table audit-log-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Actor</th>
                <th>Event</th>
                <th>Resource</th>
                <th>Origin</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td>{formatDate(log.created_at)}</td>
                  <td>{log.actor_email || 'Deleted account'}</td>
                  <td>{log.event_type}</td>
                  <td>
                    {log.resource_type}
                    {log.resource_id ? ` / ${log.resource_id}` : ''}
                  </td>
                  <td>{log.ip_address || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {pagination && (
        <div className="admin-security-pagination">
          <span>
            Page {pagination.page} of {pagination.totalPages || 1}
            {' · '}{pagination.total} events
          </span>
          <div>
            <button
              disabled={page <= 1}
              onClick={() => {
                setLoading(true);
                setPage((value) => value - 1);
              }}
            >
              Previous
            </button>
            <button
              disabled={page >= pagination.totalPages}
              onClick={() => {
                setLoading(true);
                setPage((value) => value + 1);
              }}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
