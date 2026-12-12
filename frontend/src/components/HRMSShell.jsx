import { useContext, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Notifications from "./Notifications";
import { AuthContext } from "../context/AuthContext";
import API from "../services/api";
import {
  BarChart3,
  Building2,
  CalendarCheck,
  CalendarRange,
  ClipboardCheck,
  Clock3,
  FileClock,
  LayoutDashboard,
  LogOut,
  Menu,
  ScanFace,
  Search,
  Settings,
  ShieldCheck,
  UserRound,
  Users,
  X,
} from "lucide-react";

const employeeNavigation = [
  { label: "Dashboard", path: "/employee/dashboard", icon: LayoutDashboard },
  { label: "Mark Attendance", path: "/attendance", icon: ClipboardCheck },
  { label: "My Attendance", path: "/my-attendance", icon: Clock3 },
  { label: "Register Face", path: "/register-face", icon: ScanFace },
  { label: "Leave Requests", path: "/leaves", icon: FileClock },
  { label: "Reports", path: "/reports", icon: BarChart3 },
  { label: "Holidays", path: "/holidays", icon: CalendarRange },
  { label: "Settings", path: "/settings", icon: Settings },
];

const adminNavigation = [
  { label: "Admin Dashboard", path: "/admin/dashboard", icon: LayoutDashboard },
  { label: "Employees", path: "/employees", icon: Users },
  { label: "Departments", path: "/departments", icon: Building2 },
  { label: "Attendance", path: "/attendance", icon: CalendarCheck },
  { label: "Reports", path: "/reports", icon: BarChart3 },
  { label: "Leave Requests", path: "/admin/leaves", icon: FileClock },
  { label: "Holidays", path: "/admin/holidays", icon: CalendarRange },
  { label: "Shifts", path: "/shifts", icon: Clock3 },
  { label: "Live Tracking", path: "/tracking", icon: ClipboardCheck },
  { label: "Settings", path: "/settings", icon: Settings },
];

const pageTitles = {
  "/employee/dashboard": "Employee Workspace",
  "/dashboard": "Employee Workspace",
  "/admin/dashboard": "Admin Workspace",
  "/admin/leaves": "Leave Requests",
  "/admin/holidays": "Holiday Calendar",
  "/admin/users": "User Management",
  "/attendance": "Mark Attendance",
  "/my-attendance": "My Attendance",
  "/register-face": "Register Face",
  "/leaves": "Leave Requests",
  "/reports": "Reports",
  "/profile": "My Profile",
  "/holidays": "Holidays",
  "/departments": "Departments",
  "/employees": "Employees",
  "/shifts": "Shifts",
  "/analytics": "Analytics",
  "/tracking": "Live Tracking",
  "/settings": "Settings",
};

function HRMSShell({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useContext(AuthContext);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const isAdmin = user?.role === "admin";
  const navigation = isAdmin ? adminNavigation : employeeNavigation;
  const pageTitle = pageTitles[location.pathname] || "Attendance Management";

  const handleNavigation = (path) => {
    setSidebarOpen(false);
    navigate(path);
  };

  const toggleNavigation = () => {
    if (window.innerWidth <= 900) {
      setSidebarOpen(true);
    } else {
      setSidebarCollapsed((current) => !current);
    }
  };

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="hrms-shell">
      <button
        type="button"
        aria-label="Close navigation"
        className={`sidebar-overlay ${sidebarOpen ? "is-visible" : ""}`}
        onClick={() => setSidebarOpen(false)}
      />
      <aside className={`hrms-sidebar ${sidebarOpen ? "is-open" : ""} ${sidebarCollapsed ? "is-collapsed" : ""}`}>
        <div className="sidebar-brand">
          <div className="sidebar-brand-mark"><ShieldCheck size={21} /></div>
          <div>
            <strong>AttendanceHub</strong>
            <span>{isAdmin ? "Admin Workspace" : "HRMS Workspace"}</span>
          </div>
          <button type="button" className="sidebar-close" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}>
            <X size={20} />
          </button>
        </div>
        <nav className="sidebar-nav" aria-label={`${isAdmin ? "Admin" : "Employee"} navigation`}>
          <span className="sidebar-section-label">Workspace</span>
          {navigation.map(({ label, path, icon: Icon }) => {
            const active = location.pathname === path || (path === "/employee/dashboard" && location.pathname === "/dashboard");
            return (
              <button type="button" key={path} className={`sidebar-nav-item ${active ? "is-active" : ""}`} onClick={() => handleNavigation(path)}>
                <Icon size={18} />
                <span>{label}</span>
              </button>
            );
          })}
          <span className="sidebar-section-label sidebar-secondary-label">Account</span>
          {!isAdmin && <button type="button" className={`sidebar-nav-item ${location.pathname === "/profile" ? "is-active" : ""}`} onClick={() => handleNavigation("/profile")}><UserRound size={18} /><span>Profile</span></button>}
        </nav>
        <button type="button" className="sidebar-logout" onClick={handleLogout}><LogOut size={18} /><span>Logout</span></button>
      </aside>
      <div className="hrms-main">
        <header className="hrms-navbar">
          <div className="navbar-leading">
            <button type="button" className="navbar-menu" aria-label="Toggle navigation" onClick={toggleNavigation}><Menu size={21} /></button>
            <div className="navbar-title"><span className="navbar-eyebrow">Attendance Management System</span><strong>{pageTitle}</strong></div>
          </div>
          <div className="navbar-actions">
            <label className="navbar-search"><Search size={17} /><input type="search" aria-label="Search workspace" placeholder="Search workspace" /></label>
            <Notifications />
            <div className="navbar-profile">
              <div className="navbar-avatar">{user?.profile_photo ? <img src={/^https?:\/\//i.test(user.profile_photo) ? user.profile_photo : `${API.defaults.baseURL.replace(/\/api\/?$/, "")}${user.profile_photo}`} alt="" className="h-full w-full rounded-full object-cover" /> : (user?.name || "U").charAt(0).toUpperCase()}</div>
              <div className="navbar-profile-copy"><strong>{user?.name || "User"}</strong><span>{user?.role || "Employee"}</span></div>
            </div>
          </div>
        </header>
        <main className="hrms-page-content">{children}</main>
      </div>
    </div>
  );
}

export default HRMSShell;
