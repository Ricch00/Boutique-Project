
import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';

import { AuthProvider } from './context/AuthContext';
import MainLayout from './conponents/layouts/MainLayout';
import ProtectedRoute from './conponents/layouts/ProtectedRoute';
import Receipt from './pages/Receipt';
import Login from './assets/Pages/auth/Login';
const Dashboard = lazy(() => import('./assets/Pages/dashboard/Dashboard'));
import InventoryDashboard from './pages/inventory/InventoryDashboard';
import InventoryOperations from './pages/inventory/inventoryOperation';
import LowStock from './pages/inventory/LowStock';
import StockMovements from './pages/inventory/StockMovement';
import Products from './pages/Products/Products.jsx';
import Categories from './pages/categories/categories.jsx';
const POS = lazy(() => import('./pages/sales/POS'));
import SalesHistory from './pages/sales/salesHistory.jsx';
import Customers from './pages/customers/customers.jsx';
import Suppliers from './pages/suppliers/suppliers.jsx';
import Purchases from './pages/purchase/Purchase.jsx';
import Expenses from './pages/expenses/Expenses';
import Returns from './pages/returns/Returns.jsx';
import InventoryAdjustments from './pages/InventoryAdjustments';
import StaffManagement from './pages/StaffManagement';
const Reports = lazy(() => import('./pages/Reports'));
import Notifications from './pages/Notifications';
import SystemSettings from './pages/SystemSettings';
import AuditLogs from './pages/AuditLogs';
import AccessControl from './pages/AccessControl';
import SecuritySettings from './pages/SecuritySettings';
import Appearance from './pages/Appearance';
import { getAllowedRoles } from './roleAccess';

function Placeholder({ title }) {
  return (
    <div className="page-heading">
      <div>
        <p className="eyebrow">BOUTIQUEPRO MANAGEMENT</p>
        <h1>{title}</h1>
        <p>This module will be implemented in the next development stage.</p>
      </div>
    </div>
  );
}

function guard(path, element) {
  return (
    <ProtectedRoute allowedRoles={getAllowedRoles(path)}>
      {element}
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" />

        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<ProtectedRoute />}>
            <Route element={<MainLayout />}>
              <Route path="/receipts/:saleId" element={guard('/receipts/:saleId', <Receipt />)} />
              <Route path="/inventory-adjustments" element={guard('/inventory-adjustments', <InventoryAdjustments />)} />
              <Route path="/staff" element={guard('/staff', <StaffManagement />)} />
              <Route
                path="/reports"
                element={guard('/reports', (
                  <Suspense fallback={<p role="status">Loading reports…</p>}>
                    <Reports />
                  </Suspense>
                ))}
              />
              <Route path="/notifications" element={guard('/notifications', <Notifications />)} />
              <Route path="/settings" element={guard('/settings', <SystemSettings />)} />
              <Route path="/audit-logs" element={guard('/audit-logs', <AuditLogs />)} />
              <Route path="/access-control" element={guard('/access-control', <AccessControl />)} />
              <Route path="/security" element={guard('/security', <SecuritySettings />)} />
              <Route path="/appearance" element={<Appearance />} />
              <Route path="/expenses" element={guard('/expenses', <Expenses />)} />
              <Route path="/purchases" element={guard('/purchases', <Purchases />)} />
              <Route path="/sales/history" element={guard('/sales/history', <SalesHistory />)} />
              <Route
                path="/sales"
                element={guard('/sales', (
                  <Suspense fallback={<p role="status">Loading point of sale…</p>}>
                    <POS />
                  </Suspense>
                ))}
              />
              <Route path="/returns" element={guard('/returns', <Returns />)} />
              <Route path="/inventory" element={guard('/inventory', <InventoryDashboard />)} />
              <Route path="/inventory/operations" element={guard('/inventory/operations', <InventoryOperations />)} />
              <Route
                path="/"
                element={guard('/', (
                  <Suspense fallback={<p role="status">Loading dashboard…</p>}>
                    <Dashboard />
                  </Suspense>
                ))}
              />
              <Route path="/low-stock" element={guard('/low-stock', <LowStock />)} />
              <Route path="/movements" element={guard('/movements', <StockMovements />)} />
              <Route path="/products" element={guard('/products', <Products />)} />
              <Route path="/categories" element={guard('/categories', <Categories />)} />
              <Route path="/customers" element={guard('/customers', <Customers />)} />
              <Route path="/suppliers" element={guard('/suppliers', <Suppliers />)} />
            </Route>
          </Route>

          <Route path="*" element={<Placeholder title="Page not found" />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
