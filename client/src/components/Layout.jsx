// The frame around every page: sidebar on the left, current page on the right.
import { NavLink, Outlet } from 'react-router-dom';

const links = [
  { to: '/', label: 'Dashboard' },
  { to: '/students', label: 'Students' },
  { to: '/cabins', label: 'Cabins' },
  { to: '/fees', label: 'Fees' },
  { to: '/reminders', label: 'Reminders' },
  { to: '/reports', label: 'Reports' },
];

export default function Layout() {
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
      </aside>

      <main className="content">
        {/* The current page appears here */}
        <Outlet />
      </main>
    </div>
  );
}
