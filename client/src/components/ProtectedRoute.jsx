// Shows the pages inside it only to a logged-in admin.
// This is for convenience: the real protection is requireAdmin on the server.
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProtectedRoute() {
  const { admin, loading, error, checkLogin } = useAuth();
  const location = useLocation();

  if (loading) return <p className="center-page">Loading...</p>;

  if (error) {
    return (
      <div className="center-page">
        <div className="card">
          <p className="status error">{error}</p>
          <button onClick={checkLogin}>Try again</button>
        </div>
      </div>
    );
  }

  // "from" lets the Login page return to the page the admin wanted
  if (!admin) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  return <Outlet />;
}
