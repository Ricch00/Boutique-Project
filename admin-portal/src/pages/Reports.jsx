import { useCallback, useEffect, useState } from 'react';
import { Download, FileSpreadsheet, Printer, RefreshCw } from 'lucide-react';
import toast from 'react-hot-toast';
import reportsService from '../services/reportsService';
import { buildCsv, buildXlsx, formatColumn } from '../utils/reportExports';

function getToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Accra',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getInitialRange() {
  const today = getToday();
  return { startDate: `${today.slice(0, 8)}01`, endDate: today };
}

const money = (value) => `GH₵ ${Number(value || 0).toLocaleString('en-GH', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
})}`;

const reportRows = (response) =>
  Array.isArray(response?.report) ? response.report : [];

function downloadCSV(filename, rows) {
  if (!rows.length) {
    toast.error('There is no data to export.');
    return;
  }

  const content = buildCsv(rows);
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function ReportTable({ title, rows, emptyMessage }) {
  const columns = rows.length ? Object.keys(rows[0]) : [];

  return (
    <section className="report-card">
      <div className="report-card-heading">
        <div>
          <h2>{title}</h2>
          <p>{rows.length.toLocaleString()} {rows.length === 1 ? 'record' : 'records'}</p>
        </div>
        {rows.length > 0 && (
          <button
            type="button"
            className="report-secondary-button no-print"
            onClick={() => downloadCSV(`${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, rows)}
          >
            <Download size={15} /> CSV
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="report-empty">{emptyMessage || 'No records for this period.'}</p>
      ) : (
        <div className="report-table-scroll">
          <table className="report-table">
            <thead>
              <tr>
                {columns.map((column) => <th key={column}>{formatColumn(column)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id || row.product_id || row.cashier_id || index}>
                  {columns.map((column) => (
                    <td key={column}>
                      {row[column] === null ? '—' : String(row[column] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Metric({ label, value, detail }) {
  return (
    <article className="report-metric">
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  );
}

function SalesTrendChart({ rows }) {
  const width = 800;
  const height = 260;
  const left = 64;
  const right = 18;
  const top = 14;
  const bottom = 38;
  const values = rows.map((row) => Number(row.total_sales || 0));
  const maxValue = Math.max(...values, 1);
  const points = values.map((value, index) => {
    const x = rows.length <= 1
      ? (width + left - right) / 2
      : left + index * ((width - left - right) / (rows.length - 1));
    const y = top + (height - top - bottom) * (1 - value / maxValue);
    return { x, y, value, date: rows[index].sales_date };
  });
  const gridLines = [0, 0.5, 1].map((fraction) => ({
    y: top + fraction * (height - top - bottom),
    value: maxValue * (1 - fraction)
  }));
  const labelsStep = Math.max(1, Math.ceil(rows.length / 8));

  return (
    <svg
      className="sales-trend-svg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Daily completed sales trend"
      preserveAspectRatio="none"
    >
      {gridLines.map((line) => (
        <g key={line.y}>
          <line
            x1={left}
            x2={width - right}
            y1={line.y}
            y2={line.y}
            stroke="var(--border)"
            strokeDasharray="4 5"
          />
          <text x={left - 8} y={line.y + 4} textAnchor="end" className="sales-trend-label">
            {Math.round(line.value).toLocaleString('en-GH')}
          </text>
        </g>
      ))}
      {points.length > 1 && (
        <polyline
          points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="3"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      )}
      {points.map((point, index) => (
        <g key={point.date}>
          <circle
            cx={point.x}
            cy={point.y}
            r="4"
            fill="var(--surface)"
            stroke="var(--accent)"
            strokeWidth="2"
          >
            <title>{`${point.date}: ${money(point.value)}`}</title>
          </circle>
          {(index % labelsStep === 0 || index === points.length - 1) && (
            <text
              x={point.x}
              y={height - 10}
              textAnchor="middle"
              className="sales-trend-label"
            >
              {String(point.date).slice(5)}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export default function Reports() {
  const [initialRange] = useState(getInitialRange);
  const [startDate, setStartDate] = useState(initialRange.startDate);
  const [endDate, setEndDate] = useState(initialRange.endDate);
  const [reports, setReports] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReports = useCallback(async (range) => {
    if (range.startDate > range.endDate) {
      setError('Start date cannot be later than end date.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const results = await Promise.all([
        reportsService.getSales(range),
        reportsService.getSalesTrend(range),
        reportsService.getCashiers(range),
        reportsService.getPaymentMethods(range),
        reportsService.getProducts(range),
        reportsService.getInventory(),
        reportsService.getExpenses(range),
        reportsService.getProfitLoss(range)
      ]);
      setReports({
        sales: results[0]?.report || {},
        trend: reportRows(results[1]),
        cashiers: reportRows(results[2]),
        payments: reportRows(results[3]),
        products: reportRows(results[4]),
        inventory: reportRows(results[5]),
        expenses: reportRows(results[6]),
        profitLoss: results[7]?.report || {}
      });
    } catch (requestError) {
      const message = requestError.response?.data?.message || 'Unable to load reports.';
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts the initial asynchronous report request.
    void loadReports(initialRange);
  }, [initialRange, loadReports]);

  const handleGenerate = () => {
    void loadReports({ startDate, endDate });
  };

  const profitLossRows = reports ? [
    { metric: 'Gross sales', amount: reports.profitLoss.gross_sales },
    { metric: 'Discounts', amount: reports.profitLoss.discounts },
    { metric: 'Sales tax', amount: reports.profitLoss.sales_tax },
    { metric: 'Net sales after discounts and refunds', amount: reports.profitLoss.net_sales },
    { metric: 'Cost of goods sold', amount: reports.profitLoss.cost_of_goods_sold },
    { metric: 'Returned inventory cost adjustment', amount: reports.profitLoss.returned_inventory_cost },
    { metric: 'Gross profit', amount: reports.profitLoss.gross_profit },
    { metric: 'Operating expenses', amount: reports.profitLoss.operating_expenses },
    { metric: 'Net profit', amount: reports.profitLoss.net_profit }
  ] : [];

  const exportWorkbook = async () => {
    if (!reports) {
      toast.error('Generate reports before exporting.');
      return;
    }

    try {
      const sheets = [
        ['Sales Summary', [reports.sales]],
        ['Sales Trend', reports.trend],
        ['Cashiers', reports.cashiers],
        ['Payment Methods', reports.payments],
        ['Product Sales', reports.products],
        ['Inventory', reports.inventory],
        ['Expenses', reports.expenses],
        ['Profit and Loss', profitLossRows]
      ];
      const data = await buildXlsx(sheets);
      const blob = new Blob([data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `boutiquepro-reports-${startDate}-to-${endDate}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (exportError) {
      console.error('Unable to export Excel workbook:', exportError);
      toast.error('Unable to export the Excel workbook.');
    }
  };

  const sales = reports?.sales || {};
  const profitLoss = reports?.profitLoss || {};

  return (
    <div className="reports-page">
      <header className="reports-heading">
        <div>
          <p className="eyebrow">BUSINESS INTELLIGENCE</p>
          <h1>Reports &amp; Analytics</h1>
          <p>Sales performance, stock valuation, and operating results.</p>
        </div>
        <div className="reports-actions no-print">
          <button type="button" className="report-secondary-button" onClick={() => window.print()}>
            <Printer size={16} /> PDF / Print
          </button>
          <button
            type="button"
            className="report-primary-button"
            onClick={exportWorkbook}
            disabled={!reports || loading}
          >
            <FileSpreadsheet size={16} /> Export Excel
          </button>
        </div>
      </header>

      <section className="report-card report-filters no-print">
        <label>
          Start date
          <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
        </label>
        <label>
          End date
          <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
        </label>
        <button
          type="button"
          className="report-primary-button"
          disabled={loading}
          onClick={handleGenerate}
        >
          <RefreshCw size={16} /> {loading ? 'Generating…' : 'Generate reports'}
        </button>
      </section>

      {error && <div className="report-error" role="alert">{error}</div>}
      {loading && !reports && <p className="report-loading" role="status">Loading reports…</p>}

      {reports && (
        <div className={`reports-content${loading ? ' is-refreshing' : ''}`}>
          <section className="report-metrics-grid" aria-label="Sales and profit summary">
            <Metric label="Net sales" value={money(sales.total_sales)} detail="Completed transactions" />
            <Metric label="Transactions" value={Number(sales.total_transactions || 0).toLocaleString()} />
            <Metric label="Gross profit" value={money(profitLoss.gross_profit)} />
            <Metric label="Net profit" value={money(profitLoss.net_profit)} />
            <Metric label="Inventory at cost" value={money(
              reports.inventory.reduce((sum, item) => sum + Number(item.stock_cost_value || 0), 0)
            )} />
          </section>

          <section className="report-card report-chart-card">
            <div className="report-card-heading">
              <div>
                <h2>Sales trend</h2>
                <p>Daily completed sales in the selected period</p>
              </div>
              <button
                type="button"
                className="report-secondary-button no-print"
                onClick={() => downloadCSV('sales-trend.csv', reports.trend)}
              >
                <Download size={15} /> CSV
              </button>
            </div>
            {reports.trend.length ? (
              <div className="report-chart">
                <SalesTrendChart rows={reports.trend} />
              </div>
            ) : <p className="report-empty">No sales recorded in this period.</p>}
          </section>

          <section className="report-section">
            <div className="report-section-heading">
              <p className="eyebrow">REVENUE</p>
              <h2>Advanced sales reports</h2>
            </div>
            <div className="report-table-grid">
              <ReportTable title="Cashier Performance" rows={reports.cashiers} />
              <ReportTable title="Payment Methods" rows={reports.payments} />
              <ReportTable title="Product Sales" rows={reports.products} />
            </div>
          </section>

          <section className="report-section">
            <div className="report-section-heading">
              <p className="eyebrow">STOCK HEALTH</p>
              <h2>Inventory report</h2>
              <p>Current branch quantities, reorder status, and inventory valuation.</p>
            </div>
            <ReportTable title="Inventory Valuation" rows={reports.inventory} />
          </section>

          <section className="report-section">
            <div className="report-section-heading">
              <p className="eyebrow">FINANCIAL SUMMARY</p>
              <h2>Profit and loss</h2>
              <p>Period sales, discounts, completed refunds, cost of goods, and recorded expenses.</p>
            </div>
            <div className="report-table-grid">
              <ReportTable
                title="Profit and Loss"
                rows={profitLossRows}
                emptyMessage="No financial data for this period."
              />
              <ReportTable title="Expenses by Category" rows={reports.expenses} />
            </div>
            <p className="report-accounting-note">
              Net profit uses recorded sales and expenses, completed refunds, and the cost of restocked returns.
              It excludes tax from revenue and does not include unrecorded overheads or income.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
