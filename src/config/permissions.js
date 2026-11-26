const permissionDefinitions = [
  { key: 'dashboard.read', label: 'View dashboard', defaultRoles: ['admin', 'manager'] },
  { key: 'branches.read', label: 'View branches', defaultRoles: ['admin', 'manager', 'inventory'] },
  { key: 'products.read', label: 'View products', defaultRoles: ['admin', 'manager', 'inventory'] },
  { key: 'products.write', label: 'Create and edit products', defaultRoles: ['admin', 'manager', 'inventory'] },
  { key: 'products.delete', label: 'Deactivate products', defaultRoles: ['admin', 'manager'] },
  { key: 'products.barcode', label: 'Look up products by barcode', defaultRoles: ['admin', 'manager', 'cashier'] },
  { key: 'categories.read', label: 'View categories', defaultRoles: ['admin', 'manager', 'inventory'] },
  { key: 'categories.write', label: 'Create and edit categories', defaultRoles: ['admin', 'manager', 'inventory'] },
  { key: 'categories.delete', label: 'Delete categories', defaultRoles: ['admin', 'manager'] },
  { key: 'inventory.read', label: 'View inventory', defaultRoles: ['admin', 'manager', 'inventory'] },
  { key: 'inventory.write', label: 'Manage inventory', defaultRoles: ['admin', 'manager', 'inventory'] },
  { key: 'inventory.delete', label: 'Delete inventory records', defaultRoles: ['admin', 'manager'] },
  { key: 'inventory_adjustments.read', label: 'View inventory adjustments', defaultRoles: ['admin', 'manager', 'inventory'] },
  { key: 'inventory_adjustments.write', label: 'Create inventory adjustments', defaultRoles: ['admin', 'manager', 'inventory'] },
  { key: 'inventory_adjustments.delete', label: 'Delete inventory adjustments', defaultRoles: ['admin', 'manager'] },
  { key: 'sales.read', label: 'View sales and sales history', defaultRoles: ['admin', 'manager', 'cashier'] },
  { key: 'sales.write', label: 'Complete sales', defaultRoles: ['admin', 'manager', 'cashier'] },
  { key: 'returns.read', label: 'View returns', defaultRoles: ['admin', 'manager', 'cashier'] },
  { key: 'returns.write', label: 'Process returns and refunds', defaultRoles: ['admin', 'manager', 'cashier'] },
  { key: 'returns.refund', label: 'Complete refund payments', defaultRoles: ['admin', 'manager'] },
  { key: 'returns.delete', label: 'Void returns', defaultRoles: ['admin', 'manager'] },
  { key: 'receipts.read', label: 'View and reprint receipts', defaultRoles: ['admin', 'manager', 'cashier'] },
  { key: 'customers.read', label: 'View customers', defaultRoles: ['admin', 'manager', 'cashier'] },
  { key: 'customers.write', label: 'Create and edit customers', defaultRoles: ['admin', 'manager', 'cashier'] },
  { key: 'customers.delete', label: 'Delete customers', defaultRoles: ['admin', 'manager', 'cashier'] },
  { key: 'suppliers.read', label: 'View suppliers', defaultRoles: ['admin', 'manager', 'inventory'] },
  { key: 'suppliers.write', label: 'Create and edit suppliers', defaultRoles: ['admin', 'manager'] },
  { key: 'suppliers.delete', label: 'Deactivate suppliers', defaultRoles: ['admin', 'manager'] },
  { key: 'purchases.read', label: 'View purchases', defaultRoles: ['admin', 'manager', 'inventory'] },
  { key: 'purchases.write', label: 'Create and receive purchases', defaultRoles: ['admin', 'manager', 'inventory'] },
  { key: 'purchases.delete', label: 'Cancel purchases', defaultRoles: ['admin', 'manager', 'inventory'] },
  { key: 'expenses.read', label: 'View expenses', defaultRoles: ['admin', 'manager'] },
  { key: 'expenses.write', label: 'Create and edit expenses', defaultRoles: ['admin', 'manager'] },
  { key: 'expenses.delete', label: 'Delete expenses', defaultRoles: ['admin'] },
  { key: 'reports.read', label: 'View reports', defaultRoles: ['admin', 'manager'] },
  { key: 'staff.read', label: 'View staff accounts', defaultRoles: ['admin'] },
  { key: 'staff.write', label: 'Manage staff accounts', defaultRoles: ['admin'] },
  { key: 'settings.read', label: 'View system settings', defaultRoles: ['admin'] },
  { key: 'settings.write', label: 'Change system settings', defaultRoles: ['admin'] },
  { key: 'notifications.read', label: 'View notifications', defaultRoles: ['admin', 'manager', 'cashier', 'inventory'] },
  { key: 'notifications.write', label: 'Manage notifications', defaultRoles: ['admin', 'manager'] },
  { key: 'audit_logs.read', label: 'View audit logs', defaultRoles: ['admin'] },
  { key: 'access_control.read', label: 'View role permissions', defaultRoles: ['admin'] },
  { key: 'access_control.write', label: 'Change role permissions', defaultRoles: ['admin'] }
];

const permissionByKey = new Map(
  permissionDefinitions.map((permission) => [permission.key, permission])
);

function getPermissionKey(req) {
  const moduleName = {
    '/api/dashboard': 'dashboard',
    '/api/branches': 'branches',
    '/api/products': 'products',
    '/api/categories': 'categories',
    '/api/inventory': 'inventory',
    '/api/inventory-adjustments': 'inventory_adjustments',
    '/api/sales': 'sales',
    '/api/returns': 'returns',
    '/api/receipts': 'receipts',
    '/api/customers': 'customers',
    '/api/suppliers': 'suppliers',
    '/api/purchases': 'purchases',
    '/api/expenses': 'expenses',
    '/api/reports': 'reports',
    '/api/staff': 'staff',
    '/api/settings': 'settings',
    '/api/notifications': 'notifications',
    '/api/audit-logs': 'audit_logs',
    '/api/access-control': 'access_control'
  }[req.baseUrl.replace(/\/$/, '')];

  if (!moduleName) return null;
  if (moduleName === 'products' && req.path.startsWith('/barcode/')) {
    return 'products.barcode';
  }
  if (moduleName === 'returns' && req.path.includes('/refund/')) {
    return 'returns.refund';
  }

  const action = req.method === 'GET'
    ? 'read'
    : req.method === 'DELETE'
      ? 'delete'
      : 'write';
  const key = `${moduleName}.${action}`;
  return permissionByKey.has(key) ? key : null;
}

module.exports = { permissionDefinitions, permissionByKey, getPermissionKey };
