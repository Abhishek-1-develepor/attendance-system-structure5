import { useContext, useEffect, useRef, useState } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Attendance from "./pages/Attendance";
import RegisterFace from "./pages/RegisterFace";
import AdminDashboard from "./pages/AdminDashboard";
import AdminLeaves from "./pages/AdminLeaves";
import MyAttendance from "./pages/MyAttendance";
import Leaves from "./pages/Leaves";
import Departments from "./pages/Departments";
import Reports from "./pages/Reports";
import Employees from "./pages/Employees";
import Holidays from "./pages/Holidays";
import Shifts from "./pages/Shifts";
import Analytics from "./pages/Analytics";
import Tracking from "./pages/Tracking";
import UserManagement from "./pages/UserManagement";
import EmployeeReports from "./pages/EmployeeReports";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import { AuthContext, AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import API from "./services/api";
import socket from "./services/socket";

const outsideReasons = [
  "Client Visit",
  "Client Meeting",
  "Official Work",
  "Field Work",
  "Branch Visit",
  "Office Meeting",
  "Lunch / Meal",
  "Tea / Short Break",
  "Bank / Documentation",
  "Delivery / Collection",
  "Business Travel",
  "Personal Work",
  "Other"
];

function ReportsPage() {
  const { user } = useContext(AuthContext);
  return user?.role === "admin" ? <Reports /> : <EmployeeReports />;
}

function OutsideOfficeMonitor() {
  const { user } = useContext(AuthContext);
  const [activity, setActivity] = useState(null);
  const [activeAttendance, setActiveAttendance] = useState(null);
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [gpsError, setGpsError] = useState("");
  const [online, setOnline] = useState(navigator.onLine);
  const lastSentAt = useRef(0);

  useEffect(() => {
    if (!user || user.role === "admin") return undefined;

    const recover = async () => {
      try {
        const response = await API.get("/attendance/outside-activities/open");
        setActiveAttendance(response.data.activeAttendance || null);
        setActivity(response.data.activity || null);
      } catch (error) {
        console.error("Failed to recover outside activity", error);
      }
    };

    const handleAttendanceUpdate = () => recover();
    recover();
    socket.on("connect", recover);
    socket.on("attendance-update", handleAttendanceUpdate);

    return () => {
      socket.off("connect", recover);
      socket.off("attendance-update", handleAttendanceUpdate);
    };
  }, [user]);

  useEffect(() => {
    if (!activeAttendance || !user || user.role === "admin") return undefined;
    let trackingActive = true;

    const handleLocation = async (position) => {
      if (!trackingActive) return;
      setGpsError("");
      const now = Date.now();
      if (now - lastSentAt.current < 30000) return;
      lastSentAt.current = now;
      try {
        if (!trackingActive) return;
        const response = await API.post("/attendance/track", {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
          capturedAt: new Date(position.timestamp || now).toISOString(),
        });
        if (!response.data.ignoredForActivity) {
          setActivity(response.data.outsideActivity || null);
        }
      } catch (error) {
        console.error("Location tracking failed", error);
      }
    };

    const handleGpsError = (error) => {
      if (error.code === 1) setGpsError("Location permission is denied. Enable browser location permission to resume tracking.");
      else if (error.code === 2) setGpsError("GPS location is currently unavailable.");
      else setGpsError("GPS request timed out. Tracking will retry when available.");
    };
    const watchId = navigator.geolocation?.watchPosition(handleLocation, handleGpsError, {
      enableHighAccuracy: true,
      maximumAge: 30000,
      timeout: 10000,
    });

    return () => {
      trackingActive = false;
      if (watchId !== undefined) navigator.geolocation.clearWatch(watchId);
    };
  }, [activeAttendance, user]);

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const saveReason = async (event) => {
    event.preventDefault();
    if (!activity?.id || !reason || (reason === "Other" && !description.trim())) return;
    setSaving(true);
    try {
      const response = await API.post(`/attendance/outside-activities/${activity.id}/reason`, { reason, description });
      setActivity((current) => ({ ...current, reason, description, status: response.data.status, approval_status: response.data.approvalStatus }));
    } catch (error) {
      alert(error.response?.data?.message || "Unable to save outside-office reason");
    } finally {
      setSaving(false);
    }
  };

  if (!activity || activity.reason) {
    if (!activeAttendance || user?.role === "admin" || (online && !gpsError)) return null;
    return <div className="fixed bottom-4 left-4 right-4 z-[9999] rounded-xl border border-amber-300/30 bg-slate-900 p-4 text-sm text-amber-100 shadow-xl"><strong>{online ? "GPS tracking unavailable" : "Network disconnected"}</strong><p className="mt-1">{online ? gpsError : "Location updates will resume after the network reconnects. Tracking is not continuous while this browser is closed."}</p></div>;
  }

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 p-4">
      <form onSubmit={saveReason} className="w-full max-w-md rounded-2xl border border-amber-300/30 bg-slate-900 p-6 text-white shadow-2xl">
        {!online && <p className="mb-3 rounded bg-red-500/10 p-2 text-sm text-red-200">Network disconnected. Reason submission will require reconnection.</p>}
        {gpsError && <p className="mb-3 rounded bg-amber-500/10 p-2 text-sm text-amber-200">{gpsError}</p>}
        <h2 className="text-xl font-bold text-amber-300">⚠️ You are outside the office area</h2>
        <p className="mt-2 text-sm text-slate-300">Select a reason. Attendance will remain unchanged.</p>
        <label className="mt-5 block text-sm text-slate-300">
          Reason
          <select value={reason} onChange={(event) => setReason(event.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-white" required>
            <option value="">Select a reason</option>
            {outsideReasons.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        {reason === "Other" && (
          <label className="mt-4 block text-sm text-slate-300">
            Description
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={255} className="mt-1 min-h-20 w-full rounded-lg border border-white/10 bg-slate-950 p-3 text-white" required />
          </label>
        )}
        <button type="submit" disabled={saving} className="mt-5 w-full rounded-lg bg-amber-500 px-4 py-3 font-semibold text-slate-950 disabled:opacity-50">{saving ? "Saving..." : "Save reason"}</button>
      </form>
    </div>
  );
}

function RouteTransition() {
  const location = useLocation();

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        className="route-transition"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -6 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
      >
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/employee/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/register-face" element={<ProtectedRoute><RegisterFace /></ProtectedRoute>} />
          <Route path="/attendance" element={<ProtectedRoute><Attendance /></ProtectedRoute>} />
          <Route path="/my-attendance" element={<ProtectedRoute><MyAttendance /></ProtectedRoute>} />
          <Route path="/leaves" element={<ProtectedRoute><Leaves /></ProtectedRoute>} />
          <Route path="/departments" element={<ProtectedRoute requireAdmin><Departments /></ProtectedRoute>} />
          <Route path="/reports" element={<ProtectedRoute><ReportsPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute requireEmployee><Profile /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
          <Route path="/employees" element={<ProtectedRoute requireAdmin><Employees /></ProtectedRoute>} />
          <Route path="/holidays" element={<ProtectedRoute><Holidays /></ProtectedRoute>} />
          <Route path="/shifts" element={<ProtectedRoute><Shifts /></ProtectedRoute>} />
          <Route path="/analytics" element={<ProtectedRoute requireAdmin><Analytics /></ProtectedRoute>} />
          <Route path="/tracking" element={<ProtectedRoute requireAdmin><Tracking /></ProtectedRoute>} />
          <Route path="/admin/dashboard" element={<ProtectedRoute requireAdmin><AdminDashboard /></ProtectedRoute>} />
          <Route path="/admin/leaves" element={<ProtectedRoute requireAdmin><AdminLeaves /></ProtectedRoute>} />
          <Route path="/admin/holidays" element={<ProtectedRoute requireAdmin><Holidays /></ProtectedRoute>} />
          <Route path="/admin/users" element={<ProtectedRoute requireAdmin><UserManagement /></ProtectedRoute>} />
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  );
}

function App() {
  return (
    <AuthProvider>
      <OutsideOfficeMonitor />
      <RouteTransition />
    </AuthProvider>
  );
}

export default App;