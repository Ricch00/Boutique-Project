
import { useCallback, useEffect, useState } from 'react';
import {
  Package,
  Boxes,
  AlertTriangle,
  Wallet,
  ArrowUpRight,
  RefreshCw
} from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import inventoryService from '../../../services/InventoryServices';

function StatCard({ title, value, description, icon: Icon, color }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${color}`}>
        <Icon size={22} />
      </div>

      <p className="stat-title">{title}</p>
      <h2>{value}</h2>
      <span className="stat-description">{description}</span>
    </div>
  );
}

export default function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [lowStock, setLowStock] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    try {
      const [lowStockResponse, summaryResponse] = await Promise.all([
        inventoryService.getLowStock(),
        inventoryService.getSummary()
      ]);
      const lowStockItems = lowStockResponse.data.products || [];

      setSummary(summaryResponse.data.summary || {});
      setLowStock(lowStockItems);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Unable to load dashboard information.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts async data loading; updates follow the response.
    void loadDashboard();
  }, [loadDashboard]);

  const formatCurrency = (value) =>
    new Intl.NumberFormat('en-GH', {
      style: 'currency',
      currency: 'GHS',
      maximumFractionDigits: 2
    }).format(Number(value || 0));

  return (
    <div className="dashboard">
      <div className="page-heading">
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h1>Dashboard</h1>
          <p>Welcome back. Here's what's happening in your boutique.</p>
        </div>

        <button
          className="refresh-button"
          onClick={() => {
            setLoading(true);
            void loadDashboard();
          }}
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      <div className="stats-grid">
        <StatCard
          title="Products Tracked"
          value={loading ? '...' : summary?.productsTracked ?? 0}
          description="Products with stock records"
          icon={Package}
          color="green"
        />

        <StatCard
          title="Total Stock Units"
          value={loading ? '...' : Number(summary?.totalUnits || 0).toLocaleString()}
          description="Units across all branches"
          icon={Boxes}
          color="blue"
        />

        <StatCard
          title="Low Stock Entries"
          value={loading ? '...' : summary?.lowStockEntries ?? 0}
          description="Items requiring attention"
          icon={AlertTriangle}
          color="orange"
        />

        <StatCard
          title="Stock Cost Value"
          value={loading ? '...' : formatCurrency(summary?.stockCostValue)}
          description="Based on product cost prices"
          icon={Wallet}
          color="purple"
        />
      </div>

      <div className="dashboard-grid">
        <section className="panel low-stock-panel">
          <div className="panel-heading">
            <div>
              <h3>Low Stock Alerts</h3>
              <p>Products that need replenishment</p>
            </div>

            <Link to="/low-stock" className="view-link">
              View all <ArrowUpRight size={15} />
            </Link>
          </div>

          {loading ? (
            <p className="empty-message">Loading inventory...</p>
          ) : lowStock.length === 0 ? (
            <p className="empty-message">
              No low-stock products. Your inventory is looking good.
            </p>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>PRODUCT</th>
                    <th>BRANCH</th>
                    <th>AVAILABLE</th>
                    <th>REORDER LEVEL</th>
                    <th>STATUS</th>
                  </tr>
                </thead>

                <tbody>
                  {lowStock.slice(0, 6).map((item) => (
                    <tr key={`${item.productId}-${item.branchId}`}>
                      <td>
                        <strong>{item.productName}</strong>
                        <small>{item.sku}</small>
                      </td>
                      <td>{item.branchName}</td>
                      <td>{item.quantity}</td>
                      <td>{item.reorderLevel}</td>
                      <td>
                        <span className="status-badge warning">
                          Low stock
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel quick-actions">
          <div className="panel-heading">
            <div>
              <h3>Quick Actions</h3>
              <p>Common inventory operations</p>
            </div>
          </div>

          <Link to="/inventory" className="action-link">
            <span className="action-icon green">
              <Boxes size={20} />
            </span>
            <span>
              <strong>View Inventory</strong>
              <small>Manage available stock</small>
            </span>
            <ArrowUpRight size={17} />
          </Link>

          <Link to="/low-stock" className="action-link">
            <span className="action-icon orange">
              <AlertTriangle size={20} />
            </span>
            <span>
              <strong>Low Stock</strong>
              <small>Review products to reorder</small>
            </span>
            <ArrowUpRight size={17} />
          </Link>

          <Link to="/movements" className="action-link">
            <span className="action-icon blue">
              <RefreshCw size={20} />
            </span>
            <span>
              <strong>Stock Movements</strong>
              <small>Review inventory history</small>
            </span>
            <ArrowUpRight size={17} />
          </Link>
        </section>
      </div>
    </div>
  );
}
