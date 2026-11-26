
import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search, History } from 'lucide-react';
import toast from 'react-hot-toast';

import inventoryService from '../../services/InventoryServices';
import branchService from '../../services/branchService';
import { useAuth } from '../../context/AuthContext';

const movementLabels = {
  opening: 'Opening Stock',
  purchase: 'Purchase',
  sale: 'Sale',
  sale_void: 'Voided Sale',
  return: 'Return',
  adjustment: 'Adjustment',
  transfer_in: 'Transfer In',
  transfer_out: 'Transfer Out'
};

export default function StockMovements() {
  const { user } = useAuth();
  const [movements, setMovements] = useState([]);
  const [branches, setBranches] = useState([]);
  const [search, setSearch] = useState('');
  const [branchId, setBranchId] = useState('');
  const [movementType, setMovementType] = useState('');
  const [loading, setLoading] = useState(true);

  const loadOptions = useCallback(async () => {
    try {
      const response = await branchService.getBranches();
      const data = response.data;

      setBranches(
        data.branches ||
        data.data?.branches ||
        []
      );
    } catch {
      toast.error('Unable to load branch options.');
    }
  }, []);

  const loadMovements = useCallback(async () => {
    try {
      const params = {};

      if (branchId) params.branchId = branchId;
      if (movementType) params.movementType = movementType;

      const response = await inventoryService.getMovements(params);
      const data = response.data;

      const rows =
        data.movements ||
        data.data?.movements ||
        data.data ||
        [];

      setMovements(Array.isArray(rows) ? rows : []);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to load stock movements.'
      );
    } finally {
      setLoading(false);
    }
  }, [branchId, movementType]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts async data loading; updates follow the response.
    void loadOptions();
  }, [loadOptions]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts async data loading; updates follow the response.
    void loadMovements();
  }, [loadMovements]);

  const filteredMovements = movements.filter((item) => {
    const product = item.product_name || item.name || '';
    const reference = item.reference_id || item.reference_no || '';
    const note = item.note || '';

    const query = search.toLowerCase();

    return (
      product.toLowerCase().includes(query) ||
      String(reference).toLowerCase().includes(query) ||
      note.toLowerCase().includes(query)
    );
  });

  function formatDate(value) {
    if (!value) return '—';

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleString('en-GH', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });
  }

  return (
    <div className="inventory-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">BOUTIQUEPRO MANAGEMENT</p>
          <h1>Stock Movement History</h1>
          <p>
            {user?.role === 'admin'
              ? 'Review stock movements across your branches.'
              : 'Review stock movements for your assigned branch.'}
          </p>
        </div>

        <button
          className="inventory-refresh"
          onClick={() => {
            setLoading(true);
            void loadMovements();
          }}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      <div className="movement-summary">
        <History size={22} />
        <div>
          <span>Records displayed</span>
          <strong>{filteredMovements.length}</strong>
        </div>
      </div>

      <div className="inventory-table-card">
        <div className="movement-filters">
          <div className="inventory-search">
            <Search size={18} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search product, reference or note..."
            />
          </div>

          {user?.role === 'admin' && (
            <select
              value={branchId}
              onChange={(event) => {
                setLoading(true);
                setBranchId(event.target.value);
              }}
            >
              <option value="">All branches</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={movementType}
            onChange={(event) => {
              setLoading(true);
              setMovementType(event.target.value);
            }}
          >
            <option value="">All movement types</option>
            {Object.entries(movementLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="inventory-loading">Loading movement history...</div>
        ) : filteredMovements.length === 0 ? (
          <div className="inventory-empty">
            <History size={35} />
            <h3>No stock movements found</h3>
            <p>Stock receipts, adjustments and other movements will appear here.</p>
          </div>
        ) : (
          <div className="inventory-table-wrapper">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Branch</th>
                  <th>Movement</th>
                  <th>Quantity Change</th>
                  <th>Reference</th>
                  <th>Notes</th>
                </tr>
              </thead>

              <tbody>
                {filteredMovements.map((item, index) => {
                  const change = Number(item.quantityChange ?? item.quantity_change ?? 0);

                  return (
                    <tr key={item.id || index}>
                      <td>{formatDate(item.createdAt || item.created_at)}</td>
                      <td>
                        <strong>{item.productName || item.product_name || '—'}</strong>
                      </td>
                      <td>{item.branchName || item.branch_name || '—'}</td>
                      <td>
                        {movementLabels[item.movementType || item.movement_type] || item.movementType || item.movement_type}
                      </td>
                      <td>
                        <span className={
                          change >= 0
                            ? 'movement-quantity positive'
                            : 'movement-quantity negative'
                        }>
                          {change > 0 ? '+' : ''}{change.toLocaleString('en-GH')}
                        </span>
                      </td>
                      <td>{item.referenceNo || item.reference_no || item.referenceId || item.reference_id || '—'}</td>
                      <td>{item.note || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
