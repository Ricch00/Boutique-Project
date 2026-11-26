const adminManager = ['admin', 'manager'];
const inventoryRoles = ['admin', 'manager', 'inventory'];
const salesRoles = ['admin', 'manager', 'cashier'];
const allRoles = ['admin', 'manager', 'cashier', 'inventory'];

const routePermissions = {
  '/': 'dashboard.read',
  '/inventory': 'inventory.read',
  '/inventory/operations': 'inventory.write',
  '/low-stock': 'inventory.read',
  '/movements': 'inventory.read',
  '/inventory-adjustments': 'inventory_adjustments.read',
  '/products': 'products.read',
  '/categories': 'categories.read',
  '/purchases': 'purchases.read',
  '/suppliers': 'suppliers.read',
  '/sales': 'sales.write',
  '/sales/history': 'sales.read',
  '/customers': 'customers.read',
  '/returns': 'returns.read',
  '/receipts/:saleId': 'receipts.read',
  '/expenses': 'expenses.read',
  '/reports': 'reports.read',
  '/staff': 'staff.read',
  '/settings': 'settings.read',
  '/notifications': 'notifications.read',
  '/audit-logs': 'audit_logs.read',
  '/access-control': 'access_control.read'
};

export const routeAccess = {
  '/': adminManager,
  '/inventory': inventoryRoles,
  '/inventory/operations': inventoryRoles,
  '/low-stock': inventoryRoles,
  '/movements': inventoryRoles,
  '/inventory-adjustments': inventoryRoles,
  '/products': inventoryRoles,
  '/categories': inventoryRoles,
  '/purchases': inventoryRoles,
  '/suppliers': inventoryRoles,
  '/sales': salesRoles,
  '/sales/history': salesRoles,
  '/customers': salesRoles,
  '/returns': salesRoles,
  '/receipts/:saleId': salesRoles,
  '/expenses': adminManager,
  '/reports': adminManager,
  '/staff': ['admin'],
  '/settings': ['admin'],
  '/notifications': allRoles,
  '/audit-logs': ['admin'],
  '/access-control': ['admin'],
  '/security': allRoles,
  '/appearance': allRoles
};

export const homeRouteByRole = {
  admin: '/',
  manager: '/',
  cashier: '/sales',
  inventory: '/inventory'
};

export function getRoutePermission(path) {
  if (path.startsWith('/receipts/')) {
    return routePermissions['/receipts/:saleId'];
  }
  return routePermissions[path];
}

export function getAllowedRoles(path) {
  if (path.startsWith('/receipts/')) {
    return routeAccess['/receipts/:saleId'];
  }

  return routeAccess[path] || [];
}

export function canAccessRoute(role, path, permissions) {
  const permission = getRoutePermission(path);
  if (permission && typeof permissions?.[permission] === 'boolean') {
    return permissions[permission];
  }
  return getAllowedRoles(path).includes(role);
}
