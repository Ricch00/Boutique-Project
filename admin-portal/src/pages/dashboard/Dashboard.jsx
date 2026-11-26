
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  RefreshCw,
  TrendingUp,
  ShoppingCart,
  Wallet,
  Package,
  AlertTriangle,
  Receipt,
  Truck
} from 'lucide-react';

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';

import dashboardService from '../../services/dashboardService';

const formatMoney = (value) =>
  new Intl.NumberFormat('en-GH', {
    style: 'currency',
    currency: 'GHS',
    maximumFractionDigits: 2
  }).format(Number(value || 0));

const formatDate = (value) => {
  if (!value) return '—';

  return new Date(value).toLocaleDateString('en-GH', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

const formatTime = (value) => {
  if (!value) return '';

  return new Date(value).toLocaleTimeString('en-GH', {
    hour: '2-digit',
    minute: '2-digit'
  });
};

const paymentColors = [
  '#2563eb',
  '#16a34a',
  '#d97706',
  '#9333ea',
  '#0891b2'
];

function MetricCard({ title, value, subtitle, icon: Icon, color }) {
  return (
    <div className="bp-metric-card">
      <div className="bp-metric-content">
        <span>{title}</span>
        <strong>{value}</strong>
        <small>{subtitle}</small>
      </div>

      <div
        className="bp-metric-icon"
        style={{ background: `${color}18`, color }}
      >
        <Icon size={23} />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadDashboard() {
    try {
      setLoading(true);

      const response = await dashboardService.getDashboard();

      if (!response.data.success) {
        throw new Error('Dashboard data could not be loaded.');
      }

      setDashboard(response.data);
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        error.message ||
        'Unable to load dashboard.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timeoutId = window.setTimeout(loadDashboard, 0);
    return () => window.clearTimeout(timeoutId);
  }, []);

  if (loading && !dashboard) {
    return (
      <div className="bp-dashboard-loading">
        <RefreshCw className="bp-spin" size={24} />
        <p>Loading BoutiquePro dashboard...</p>
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="bp-dashboard-error">
        <h2>Dashboard unavailable</h2>
        <p>We could not retrieve your business statistics.</p>
        <button onClick={loadDashboard}>
          <RefreshCw size={16} />
          Try again
        </button>
      </div>
    );
  }

  const summary = dashboard.summary || {};
  const weeklySales = (dashboard.weeklySales || []).map((item) => ({
    ...item,
    day: new Date(item.sale_date).toLocaleDateString('en-GH', {
      weekday: 'short'
    }),
    total_sales: Number(item.total_sales || 0)
  }));

  const paymentBreakdown = (dashboard.paymentBreakdown || []).map(
    (item) => ({
      ...item,
      total_amount: Number(item.total_amount || 0)
    })
  );

  const topProducts = dashboard.topProducts || [];
  const recentSales = dashboard.recentSales || [];

  return (
    <div className="bp-dashboard">
      <div className="bp-dashboard-header">
        <div>
          <h1>Dashboard</h1>
          <p>Here's an overview of your boutique's performance.</p>
        </div>

        <button
          className="bp-refresh-button"
          onClick={loadDashboard}
          disabled={loading}
        >
          <RefreshCw
            size={17}
            className={loading ? 'bp-spin' : ''}
          />
          Refresh
        </button>
      </div>

      <div className="bp-dashboard-date">
        {new Date().toLocaleDateString('en-GH', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        })}
      </div>

      <section className="bp-metrics-grid">
        <MetricCard
          title="Today's Sales"
          value={formatMoney(summary.today_sales)}
          subtitle={`${summary.today_transactions || 0} transactions today`}
          icon={Wallet}
          color="#2563eb"
        />

        <MetricCard
          title="Monthly Sales"
          value={formatMoney(summary.monthly_sales)}
          subtitle={`${summary.monthly_transactions || 0} transactions this month`}
          icon={TrendingUp}
          color="#16a34a"
        />

        <MetricCard
          title="Gross Profit"
          value={formatMoney(summary.monthly_gross_profit)}
          subtitle="This month"
          icon={ShoppingCart}
          color="#7c3aed"
        />

        <MetricCard
          title="Monthly Expenses"
          value={formatMoney(summary.monthly_expenses)}
          subtitle={`${summary.monthly_expense_count || 0} expense records`}
          icon={Receipt}
          color="#dc2626"
        />

        <MetricCard
          title="Inventory Cost Value"
          value={formatMoney(summary.inventory_cost_value)}
          subtitle={`${summary.total_products || 0} active products`}
          icon={Package}
          color="#0891b2"
        />

        <MetricCard
          title="Low Stock Items"
          value={Number(summary.low_stock_count || 0).toLocaleString()}
          subtitle="Products at or below reorder level"
          icon={AlertTriangle}
          color="#d97706"
        />

        <MetricCard
          title="Inventory Retail Value"
          value={formatMoney(summary.inventory_retail_value)}
          subtitle="Current stock at selling prices"
          icon={TrendingUp}
          color="#0f766e"
        />

        <MetricCard
          title="Pending Purchases"
          value={Number(summary.pending_purchases || 0).toLocaleString()}
          subtitle={`${summary.received_this_month || 0} received this month`}
          icon={Truck}
          color="#9333ea"
        />
      </section>

      <section className="bp-dashboard-charts">
        <div className="bp-dashboard-panel bp-sales-chart">
          <div className="bp-panel-heading">
            <div>
              <h2>Sales Overview</h2>
              <p>Sales performance over the last seven days</p>
            </div>
          </div>

          {weeklySales.length > 0 ? (
            <div className="bp-chart-area">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={weeklySales}>
                  <defs>
                    <linearGradient
                      id="salesGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#2563eb"
                        stopOpacity={0.3}
                      />
                      <stop
                        offset="95%"
                        stopColor="#2563eb"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>

                  <CartesianGrid strokeDasharray="3 3" vertical={false} />

                  <XAxis dataKey="day" />
                  <YAxis
                    tickFormatter={(value) =>
                      `₵${Number(value).toLocaleString()}`
                    }
                  />

                  <Tooltip
                    formatter={(value) => [
                      formatMoney(value),
                      'Sales'
                    ]}
                  />

                  <Area
                    type="monotone"
                    dataKey="total_sales"
                    stroke="#2563eb"
                    strokeWidth={3}
                    fill="url(#salesGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="bp-chart-empty">No sales data available.</div>
          )}
        </div>

        <div className="bp-dashboard-panel bp-payment-panel">
          <div className="bp-panel-heading">
            <div>
              <h2>Payment Methods</h2>
              <p>Payment breakdown this month</p>
            </div>
          </div>

          {paymentBreakdown.length > 0 ? (
            <>
              <div className="bp-payment-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paymentBreakdown}
                      dataKey="total_amount"
                      nameKey="payment_method"
                      innerRadius={55}
                      outerRadius={90}
                      paddingAngle={3}
                    >
                      {paymentBreakdown.map((item, index) => (
                        <Cell
                          key={item.payment_method}
                          fill={paymentColors[index % paymentColors.length]}
                        />
                      ))}
                    </Pie>

                    <Tooltip
                      formatter={(value) => formatMoney(value)}
                    />

                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="bp-payment-list">
                {paymentBreakdown.map((payment, index) => (
                  <div
                    className="bp-payment-row"
                    key={payment.payment_method}
                  >
                    <span>
                      <i
                        style={{
                          background:
                            paymentColors[index % paymentColors.length]
                        }}
                      />
                      {payment.payment_method}
                    </span>

                    <strong>{formatMoney(payment.total_amount)}</strong>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="bp-chart-empty">
              No payment records available this month.
            </div>
          )}
        </div>
      </section>

      <section className="bp-dashboard-lower">
        <div className="bp-dashboard-panel">
          <div className="bp-panel-heading">
            <div>
              <h2>Best-Selling Products</h2>
              <p>Top five products this month</p>
            </div>
          </div>

          {topProducts.length === 0 ? (
            <div className="bp-chart-empty">
              No product sales available this month.
            </div>
          ) : (
            <div className="bp-table-scroll">
              <table className="bp-dashboard-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Quantity Sold</th>
                    <th>Sales</th>
                  </tr>
                </thead>

                <tbody>
                  {topProducts.map((product) => (
                    <tr key={product.product_id}>
                      <td>{product.product_name}</td>
                      <td>{Number(product.quantity_sold).toLocaleString()}</td>
                      <td>{formatMoney(product.sales_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bp-dashboard-panel">
          <div className="bp-panel-heading">
            <div>
              <h2>Recent Sales</h2>
              <p>Latest completed transactions</p>
            </div>
          </div>

          {recentSales.length === 0 ? (
            <div className="bp-chart-empty">
              No completed sales found.
            </div>
          ) : (
            <div className="bp-table-scroll">
              <table className="bp-dashboard-table">
                <thead>
                  <tr>
                    <th>Receipt</th>
                    <th>Customer</th>
                    <th>Amount</th>
                    <th>Time</th>
                  </tr>
                </thead>

                <tbody>
                  {recentSales.map((sale) => (
                    <tr key={sale.id}>
                      <td>{sale.receipt_no}</td>
                      <td>{sale.customer_name || 'Walk-in'}</td>
                      <td>{formatMoney(sale.total_amount)}</td>
                      <td>
                        {formatDate(sale.created_at)}
                        <small className="bp-time">
                          {formatTime(sale.created_at)}
                        </small>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
