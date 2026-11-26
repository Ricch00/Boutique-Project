
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, Search } from 'lucide-react';
import toast from 'react-hot-toast';

import inventoryService from '../../services/InventoryServices';

export default function LowStock() {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadLowStock = useCallback(async () => {
    try {
      const response = await inventoryService.getLowStock();
      const data = response.data;

      const rows =
        data.products ||
        data.data?.products ||
        data.lowStock ||
        data.data?.lowStock ||
        [];

      setProducts(Array.isArray(rows) ? rows : []);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to load low-stock products.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts async data loading; updates follow the response.
    void loadLowStock();
  }, [loadLowStock]);

  const filteredProducts = products.filter((product) => {
    const name = product.productName || product.product_name || product.name || '';
    const barcode = product.barcode || '';

    const query = search.toLowerCase();

    return (
      name.toLowerCase().includes(query) ||
      barcode.toLowerCase().includes(query)
    );
  });

  return (
    <div className="inventory-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">BOUTIQUEPRO MANAGEMENT</p>
          <h1>Low Stock Management</h1>
          <p>Identify products that need replenishment.</p>
        </div>

        <button
          className="inventory-refresh"
          onClick={() => {
            setLoading(true);
            void loadLowStock();
          }}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      <div className="low-stock-summary">
        <div className="inventory-stat-icon warning">
          <AlertTriangle size={23} />
        </div>
        <div>
          <span>Products requiring attention</span>
          <h2>{products.length}</h2>
        </div>
      </div>

      <div className="inventory-table-card">
        <div className="inventory-table-heading">
          <div>
            <h2>Replenishment List</h2>
            <p>Products at or below their reorder level.</p>
          </div>

          <div className="inventory-search">
            <Search size={18} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search products..."
            />
          </div>
        </div>

        {loading ? (
          <div className="inventory-loading">Loading low-stock products...</div>
        ) : filteredProducts.length === 0 ? (
          <div className="inventory-empty">
            <AlertTriangle size={34} />
            <h3>{products.length === 0 ? 'No low-stock products' : 'No matching products'}</h3>
            <p>
              {products.length === 0
                ? 'There are currently no products requiring replenishment.'
                : 'Try another product name or barcode.'}
            </p>
          </div>
        ) : (
          <div className="inventory-table-wrapper">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Barcode</th>
                  <th>Branch</th>
                  <th>Available Quantity</th>
                  <th>Reorder Level</th>
                  <th>Shortage</th>
                </tr>
              </thead>

              <tbody>
                {filteredProducts.map((item, index) => {
                  const quantity = Number(item.quantity || 0);
                  const reorder = Number(item.reorderLevel ?? item.reorder_level ?? 0);
                  const shortage = Math.max(0, reorder - quantity);

                  return (
                    <tr key={item.stock_id || item.id || `${item.productId || item.product_id}-${item.branchId || item.branch_id || index}`}>
                      <td>
                        <strong>{item.productName || item.product_name || item.name || 'Unnamed product'}</strong>
                      </td>
                      <td>{item.barcode || '—'}</td>
                      <td>{item.branchName || item.branch_name || '—'}</td>
                      <td>{quantity.toLocaleString('en-GH')} {item.unit || 'units'}</td>
                      <td>{reorder.toLocaleString('en-GH')}</td>
                      <td>
                        <span className="inventory-status low">
                          {shortage.toLocaleString('en-GH')}
                        </span>
                      </td>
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
