import { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  Edit,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  X
} from 'lucide-react';
import toast from 'react-hot-toast';

import expenseService from '../../services/expenseService';
import { useAuth } from '../../context/AuthContext';

function getToday() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function createEmptyForm() {
  return {
    category: '',
    description: '',
    amount: '',
    expenseDate: getToday()
  };
}

function formatMoney(value) {
  return new Intl.NumberFormat('en-GH', {
    style: 'currency',
    currency: 'GHS'
  }).format(Number(value || 0));
}

function formatDate(value) {
  if (!value) return '—';

  const date = String(value).slice(0, 10);
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-GH', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

const emptySummary = {
  total_records: 0,
  total_expenses: 0,
  this_month: 0
};

const emptyPagination = {
  page: 1,
  limit: 10,
  total: 0,
  totalPages: 1
};

export default function Expenses() {
  const { user } = useAuth();
  const canDeleteExpenses = user?.role === 'admin';
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState(emptySummary);
  const [pagination, setPagination] = useState(emptyPagination);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [form, setForm] = useState(createEmptyForm);

  const loadExpenses = useCallback(async () => {
    try {
      setLoading(true);
      const response = await expenseService.getExpenses({
        page,
        limit: 10,
        search: search.trim(),
        category: category.trim(),
        dateFrom,
        dateTo
      });

      setExpenses(response.data.expenses || []);
      setPagination(response.data.pagination || emptyPagination);
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Unable to load expenses.'
      );
    } finally {
      setLoading(false);
    }
  }, [page, search, category, dateFrom, dateTo]);

  const loadSummary = useCallback(async () => {
    try {
      const response = await expenseService.getSummary();
      setSummary(response.data.summary || emptySummary);
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Unable to load expense summary.'
      );
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadExpenses();
    }, 250);

    return () => clearTimeout(timer);
  }, [loadExpenses]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSummary();
    }, 0);

    return () => clearTimeout(timer);
  }, [loadSummary]);

  function openCreateForm() {
    setEditingExpense(null);
    setForm(createEmptyForm());
    setShowForm(true);
  }

  function openEditForm(expense) {
    setEditingExpense(expense);
    setForm({
      category: expense.category || '',
      description: expense.description || '',
      amount: String(expense.amount ?? ''),
      expenseDate: String(expense.expense_date || '').slice(0, 10)
    });
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingExpense(null);
    setForm(createEmptyForm());
  }

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const amount = Number(form.amount);
    if (
      form.category.trim().length < 2 ||
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      toast.error('Enter a category and a valid positive amount.');
      return;
    }

    const payload = {
      category: form.category.trim(),
      description: form.description.trim() || null,
      amount,
      expenseDate: form.expenseDate || undefined
    };

    try {
      setSaving(true);

      if (editingExpense) {
        await expenseService.updateExpense(editingExpense.id, payload);
        toast.success('Expense updated successfully.');
      } else {
        await expenseService.createExpense(payload);
        toast.success('Expense recorded successfully.');
      }

      closeForm();
      await Promise.all([loadExpenses(), loadSummary()]);
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Unable to save expense.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteExpense(expense) {
    if (!window.confirm(`Delete the ${expense.category} expense?`)) return;

    try {
      setDeletingId(expense.id);
      await expenseService.deleteExpense(expense.id);
      toast.success('Expense deleted successfully.');

      if (expenses.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        await loadExpenses();
      }
      await loadSummary();
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Unable to delete expense.'
      );
    } finally {
      setDeletingId(null);
    }
  }

  function changeFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  return (
    <div className="expenses-page">
      <div className="expenses-header">
        <div>
          <p className="eyebrow">BOUTIQUEPRO MANAGEMENT</p>
          <h1>Expense Management</h1>
          <p>Track and manage your store expenses.</p>
        </div>

        <button className="expense-primary-btn" onClick={openCreateForm}>
          <Plus size={18} />
          Record Expense
        </button>
      </div>

      <div className="expense-summary-grid">
        <div className="expense-summary-card">
          <span>All-Time Expenses</span>
          <strong>{formatMoney(summary.total_expenses)}</strong>
        </div>
        <div className="expense-summary-card">
          <span>This Month</span>
          <strong>{formatMoney(summary.this_month)}</strong>
        </div>
        <div className="expense-summary-card">
          <span>Total Expense Records</span>
          <strong>{summary.total_records}</strong>
        </div>
      </div>

      <div className="expense-filters">
        <div className="expense-search">
          <Search size={18} />
          <input
            value={search}
            onChange={(event) => changeFilter(setSearch, event.target.value)}
            placeholder="Search category or description..."
            aria-label="Search expenses"
          />
        </div>

        <input
          value={category}
          onChange={(event) => changeFilter(setCategory, event.target.value)}
          placeholder="Filter by category"
          aria-label="Filter by category"
        />
        <label className="expense-date-filter">
          <CalendarDays size={16} aria-hidden="true" />
          <input
            type="date"
            value={dateFrom}
            onChange={(event) => changeFilter(setDateFrom, event.target.value)}
            aria-label="From date"
          />
        </label>
        <label className="expense-date-filter">
          <CalendarDays size={16} aria-hidden="true" />
          <input
            type="date"
            value={dateTo}
            onChange={(event) => changeFilter(setDateTo, event.target.value)}
            aria-label="To date"
          />
        </label>
        <button
          className="expense-secondary-btn"
          onClick={() => {
            setLoading(true);
            void loadExpenses();
          }}
          title="Refresh expenses"
          aria-label="Refresh expenses"
        >
          <RefreshCw size={17} />
        </button>
      </div>

      <div className="expense-table-container">
        <table className="expense-table">
          <thead>
            <tr>
              <th>Category</th>
              <th>Description</th>
              <th>Date</th>
              <th>Recorded By</th>
              <th>Amount</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="6" className="expense-empty">Loading expenses...</td>
              </tr>
            ) : expenses.length === 0 ? (
              <tr>
                <td colSpan="6" className="expense-empty">
                  <Receipt size={22} />
                  <span>No expenses found.</span>
                </td>
              </tr>
            ) : expenses.map((expense) => (
              <tr key={expense.id}>
                <td>
                  <span className="expense-category">{expense.category}</span>
                </td>
                <td>{expense.description || '—'}</td>
                <td>{formatDate(expense.expense_date)}</td>
                <td>{expense.recorded_by_name || '—'}</td>
                <td className="expense-amount">{formatMoney(expense.amount)}</td>
                <td>
                  <div className="expense-actions">
                    <button
                      className="expense-icon-btn"
                      onClick={() => openEditForm(expense)}
                      title="Edit expense"
                      aria-label={`Edit ${expense.category} expense`}
                    >
                      <Edit size={16} />
                    </button>
                    {canDeleteExpenses && (
                      <button
                        className="expense-icon-btn expense-delete-btn"
                        onClick={() => void deleteExpense(expense)}
                        disabled={deletingId === expense.id}
                        title="Delete expense"
                        aria-label={`Delete ${expense.category} expense`}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="expense-pagination">
        <span>
          Showing {expenses.length} of {pagination.total} expenses
        </span>
        <div>
          <button
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => current - 1)}
          >
            Previous
          </button>
          <span>Page {page} of {Math.max(1, pagination.totalPages)}</span>
          <button
            disabled={page >= pagination.totalPages || loading}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </button>
        </div>
      </div>

      {showForm && (
        <div className="expense-modal-overlay">
          <section
            className="expense-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="expense-modal-title"
          >
            <div className="expense-modal-header">
              <div>
                <h2 id="expense-modal-title">
                  {editingExpense ? 'Edit Expense' : 'Record Expense'}
                </h2>
                <p>Enter the expense details below.</p>
              </div>
              <button
                type="button"
                className="expense-icon-btn"
                onClick={closeForm}
                aria-label="Close expense form"
              >
                <X size={19} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label>
                Category
                <input
                  value={form.category}
                  onChange={(event) => updateField('category', event.target.value)}
                  maxLength={80}
                  placeholder="e.g. Utilities"
                  required
                />
              </label>
              <label>
                Amount (GHS)
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={form.amount}
                  onChange={(event) => updateField('amount', event.target.value)}
                  required
                />
              </label>
              <label>
                Expense Date
                <input
                  type="date"
                  value={form.expenseDate}
                  onChange={(event) => updateField('expenseDate', event.target.value)}
                  required
                />
              </label>
              <label>
                Description
                <textarea
                  value={form.description}
                  onChange={(event) => updateField('description', event.target.value)}
                  maxLength={2000}
                  rows={3}
                  placeholder="Optional details"
                />
              </label>
              <div className="expense-modal-actions">
                <button
                  type="button"
                  className="expense-secondary-btn"
                  onClick={closeForm}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="expense-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? 'Saving...'
                    : editingExpense
                      ? 'Save Changes'
                      : 'Record Expense'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
