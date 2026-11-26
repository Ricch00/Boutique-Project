
import { useCallback, useEffect, useState } from 'react';
import {
  Search,
  RefreshCw,
  Package,
  AlertTriangle,
  Boxes,
  ArrowUpDown
} from 'lucide-react';
import toast from 'react-hot-toast';

import inventoryService from '../../services/InventoryServices';

export default function InventoryDashboard() {
  const [stock, setStock] = useState([]);
  const [summary, setSummary] = useState(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadInventory = useCallback(async () => {
    try {
      const [stockResponse, summaryResponse] = await Promise.all([
        inventoryService.getStock({ search }),
        inventoryService.getSummary()
      ]);

      const stockData = stockResponse.data;
      const summaryData = summaryResponse.data;

      setStock(
        stockData.stock ||
        stockData.data?.stock ||
        []
      );

      setSummary(
        summaryData.summary ||
        summaryData.data?.summary ||
        summaryData
      );
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to load inventory.'
      );
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts async data loading; updates follow the response.
    void loadInventory();
  }, [loadInventory]);

  const formatNumber = (value) =>
    Number(value || 0).toLocaleString('en-GH');

  const formatCurrency = (value) =>
    new Intl.NumberFormat('en-GH', {
      style: 'currency',
      currency: 'GHS'
    }).format(Number(value || 0));

  return (
    <div className="inventory-page">

      <div className="page-heading">
        <div>
          <p className="eyebrow">BOUTIQUEPRO MANAGEMENT</p>
          <h1>Inventory Management</h1>
          <p>Monitor products, stock levels and inventory movements.</p>
        </div>

        <button
          className="inventory-refresh"
          onClick={() => {
            setLoading(true);
            void loadInventory();
          }}
        >
          <RefreshCw size={17} />
          Refresh
        </button>
      </div>

      <div className="inventory-stats">

        <div className="inventory-stat-card">
          <div className="inventory-stat-icon">
            <Package size={22} />
          </div>
          <span>Products Tracked</span>
          <h2>{formatNumber(summary?.trackedProducts)}</h2>
        </div>

        <div className="inventory-stat-card">
          <div className="inventory-stat-icon">
            <Boxes size={22} />
          </div>
          <span>Total Stock Units</span>
          <h2>{formatNumber(summary?.totalUnits)}</h2>
        </div>

        <div className="inventory-stat-card">
          <div className="inventory-stat-icon warning">
            <AlertTriangle size={22} />
          </div>
          <span>Low Stock Items</span>
          <h2>{formatNumber(summary?.lowStockEntries)}</h2>
        </div>

        <div className="inventory-stat-card">
          <div className="inventory-stat-icon">
            <ArrowUpDown size={22} />
          </div>
          <span>Stock Cost Value</span>
          <h2>{formatCurrency(summary?.stockCostValue)}</h2>
        </div>

      </div>

      <div className="inventory-table-card">

        <div className="inventory-table-heading">
          <div>
            <h2>Stock Overview</h2>
            <p>Current stock quantities across your inventory.</p>
          </div>

          <div className="inventory-actions">
            <div className="inventory-search">
              <Search size={18} />
              <input
                type="text"
                placeholder="Search products..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="inventory-loading">
            Loading inventory...
          </div>
        ) : stock.length === 0 ? (
          <div className="inventory-empty">
            <Package size={35} />
            <h3>No inventory records found</h3>
            <p>Add products and record their opening stock to see them here.</p>
          </div>
        ) : (
          <div className="inventory-table-wrapper">
            <table className="inventory-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU / Barcode</th>
                  <th>Available Stock</th>
                  <th>Reorder Level</th>
                  <th>Cost Price</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {stock.map((item) => {
                  const quantity = Number(item.quantity || 0);
                  const reorderLevel = Number(item.reorderLevel || 0);
                  const lowStock = quantity <= reorderLevel;

                  return (
                    <tr key={item.product_id || item.id}>
                      <td>
                        <strong>{item.productName || item.name}</strong>
                        {item.branchName && <small>{item.branchName}</small>}
                      </td>

                      <td>
                        {item.barcode || item.sku || '—'}
                      </td>

                      <td>
                        <strong>{formatNumber(quantity)}</strong>
                        {' '}
                        {item.unit || 'units'}
                      </td>

                      <td>{formatNumber(reorderLevel)}</td>

                      <td>
                        Not provided
                      </td>

                      <td>
                        <span className={
                          lowStock
                            ? 'inventory-status low'
                            : 'inventory-status available'
                        }>
                          {lowStock ? 'Low Stock' : 'Available'}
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
