import { Navigate, useLocation } from "react-router-dom";
import { useContext } from "react";
import { AuthContext } from "../context/AuthContext";
import HRMSShell from "./HRMSShell";

function ProtectedRoute({ children, requireAdmin = false, requireEmployee = false }) {
  const location = useLocation();
  const { authReady, user } = useContext(AuthContext);
  const token = localStorage.getItem("token");

  if (!authReady) return null;

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  if (requireAdmin && user?.role !== "admin") {
    return <Navigate to="/employee/dashboard" replace state={{ from: location }} />;
  }

  if (requireEmployee && user?.role !== "employee") {
    return <Navigate to="/admin/dashboard" replace state={{ from: location }} />;
  }

  return <HRMSShell>{children}</HRMSShell>;
}

export default ProtectedRoute;