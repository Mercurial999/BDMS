import { NavLink } from "react-router-dom";
import { useAuth } from "../../context/useAuth";

const navigationItems: { label: string; path: string; permission: string | string[] | null }[] = [
  { label: "Dashboard", path: "/dashboard", permission: null },
  { label: "Users", path: "/users", permission: "users.read" },
  { label: "Roles", path: "/roles", permission: "roles.read" },
  { label: "Inventory", path: "/inventory", permission: "inventory.read" },
  { label: "Products", path: "/products", permission: "products.read" },
  { label: "Suppliers", path: "/suppliers", permission: "suppliers.read" },
  { label: "Purchase Orders", path: "/purchase-orders", permission: "purchase-orders.read" },
  { label: "Customers", path: "/customers", permission: "customers.read" },
  { label: "Orders", path: "/orders", permission: "orders.read" },
  { label: "Deliveries", path: "/deliveries", permission: "deliveries.read" },
  { label: "Payments", path: "/payments", permission: ["payments.read", "payments.create"] },
  { label: "Sales", path: "/sales", permission: "reports.read" },
  { label: "Reports", path: "/reports", permission: "reports.read" },
];

function Sidebar() {
  const { logout, hasPermission } = useAuth();

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="sidebar-brand-mark"><span aria-hidden="true">F</span><h2>FALCORE</h2></div>
        <span className="sidebar-subtitle">Consumer goods trading</span>
      </div>

      <nav className="sidebar-navigation">
        {navigationItems.filter((item) => !item.permission || (Array.isArray(item.permission) ? item.permission.some(hasPermission) : hasPermission(item.permission))).map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) => isActive ? "nav-link active" : "nav-link"}
          >
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <button type="button" onClick={logout}>Logout</button>
      </div>
    </aside>
  );
}

export default Sidebar;
