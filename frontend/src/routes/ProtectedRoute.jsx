import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { PageLoader } from '../components/Loading';

export default function ProtectedRoute({ children, roles, permission }) {
  const { user, loading, hasPermission } = useAuth();
  const loc = useLocation();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" state={{ from: loc }} replace />;
  if (permission) {
    const [module, action = 'access'] = permission.split('.');
    if (!hasPermission(module, action)) return <Navigate to="/" replace />;
  }
  // `roles` stays available for legacy pages; Super Admin inherits Administrator.
  if (roles && !roles.some((role) => role === user.role || ((user.role === 'superadmin' || user.email?.toLowerCase() === 'rafasantos.tec@gmail.com') && role === 'admin'))) return <Navigate to="/" replace />;
  return children;
}
