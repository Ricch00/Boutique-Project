import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getRoutePermission, homeRouteByRole } from '../../roleAccess';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, authReady } = useAuth();
  const location = useLocation();
  const permission = getRoutePermission(location.pathname);

  if (!authReady) {
    return <div role="status">Checking your staff access...</div>;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  const permissionGranted = permission
    ? user?.permissions?.[permission]
    : undefined;
  const allowed = typeof permissionGranted === 'boolean'
    ? permissionGranted
    : !allowedRoles || allowedRoles.includes(user?.role);

  if (!allowed) {
    const home = homeRouteByRole[user?.role];
    if (home) return <Navigate to={home} replace />;

    return (
      <div role="alert">
        <h1>Access denied</h1>
        <p>Your account does not have access to this area.</p>
      </div>
    );
  }

  return children || <Outlet />;
}
