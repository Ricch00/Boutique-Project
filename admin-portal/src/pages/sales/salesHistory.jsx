
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Eye,
  Printer,
  LoaderCircle,
  ReceiptText
} from 'lucide-react';
import toast from 'react-hot-toast';

import salesService from '../../services/salesService';

const money = (value) =>
  new Intl.NumberFormat('en-GH', {
    style: 'currency',
    currency: 'GHS'
  }).format(Number(value || 0));

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleString('en-GH', {
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    : '—';

export default function SalesHistory() {
  const navigate = useNavigate();
  const [sales, setSales] = useState([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadSales = useCallback(async () => {
    try {
      const response = await salesService.getSales({
        page,
        limit: 10,
        search: search.trim()
      });

      setSales(response.data.sales || []);
      setPagination(response.data.pagination || null);
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Unable to load sales history.'
      );
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts async data loading; updates follow the response.
    void loadSales();
  }, [loadSales]);

  return (
    <div className="sales-page">
      <div className="sales-heading">
        <div>
          <h1>Sales History</h1>
          <p>Review completed transactions and print receipts.</p>
        </div>
      </div>

      <div className="sales-search no-print">
        <Search size={19} />
        <input
          type="search"
          placeholder="Search by receipt number or cashier..."
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
      </div>

      <div className="sales-table-container">
        {loading ? (
          <div className="sales-loading">
            <LoaderCircle className="spin" size={28} />
            <p>Loading sales...</p>
          </div>
        ) : sales.length === 0 ? (
          <div className="sales-empty">
            <ReceiptText size={38} />
            <h3>No sales found</h3>
            <p>Completed transactions will appear here.</p>
          </div>
        ) : (
          <table className="sales-table">
            <thead>
              <tr>
                <th>Receipt No.</th>
                <th>Date</th>
                <th>Cashier</th>
                <th>Total</th>
                <th>Status</th>
                <th className="no-print">Action</th>
              </tr>
            </thead>
            <tbody>
              {sales.map((sale) => (
                <tr key={sale.id}>
                  <td>
                    <strong>{sale.receipt_no || sale.receiptNo}</strong>
                  </td>
                  <td>{formatDate(sale.created_at || sale.createdAt)}</td>
                  <td>{sale.cashier_name || sale.cashierName || '—'}</td>
                  <td>
                    <strong>
                      {money(sale.total_amount ?? sale.totalAmount)}
                    </strong>
                  </td>
                  <td>
                    <span className="sale-status">
                      {sale.status || 'completed'}
                    </span>
                  </td>
                  <td className="no-print">
                    <button
                      className="view-sale-button"
                      onClick={() => navigate(`/receipts/${sale.id}`)}
                    >
                      <Eye size={16} />
                      View
                    </button>
                    <button
                      className="view-sale-button"
                      onClick={() => navigate(`/receipts/${sale.id}?autoprint=1`)}
                    >
                      <Printer size={16} />
                      Reprint
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pagination && (
        <div className="sales-pagination no-print">
          <span>
            Page {pagination.page || page}
            {pagination.totalPages
              ? ` of ${pagination.totalPages}`
              : ''}
          </span>

          <div>
            <button
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </button>
            <button
              disabled={
                pagination.totalPages
                  ? page >= pagination.totalPages
                  : sales.length < 10
              }
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}