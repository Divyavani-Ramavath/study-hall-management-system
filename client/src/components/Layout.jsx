// The frame around every page: sidebar on the left, current page on the right.
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

const links = [
  { to: '/', label: 'Dashboard' },
  { to: '/students', label: 'Students' },
  { to: '/cabins', label: 'Cabins' },
  { to: '/fees', label: 'Fees' },
  { to: '/reminders', label: 'Reminders' },
  { to: '/reports', label: 'Reports' },
];

export default function Layout() {
  const { admin, logout } = useAuth();
  const [error, setError] = useState('');

  async function handleLogout() {
    setError('');
    try {
      await logout();
    } catch (err) {
      setError(`Could not log out. ${err.message}`);
    }
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <h2>Smart Study Hall</h2>
        <nav>
          {/* NavLink adds the "active" class to the link of the current page */}
          {links.map((link) => (
            <NavLink key={link.to} to={link.to}>
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="account">
          <p>
            Logged in as <strong>{admin.username}</strong>
          </p>
          <button onClick={handleLogout}>Logout</button>
          {error && <p className="status error">{error}</p>}
        </div>
      </aside>

      <main className="content">
        {/* The current page appears here */}
        <Outlet />
      </main>
    </div>
  );
}
