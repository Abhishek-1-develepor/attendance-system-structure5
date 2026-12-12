// import { useEffect, useState } from "react";
// import { useNavigate } from "react-router-dom";
// import { motion } from "framer-motion";
// import API from "../services/api";
// import socket from "../services/socket";
// import Notifications from "../components/Notifications";
// import {
//   formatAttendanceDateTime,
//   formatWorkingHours,
// } from "../utils/dateTime";
// import { Users, ArrowRight, CalendarDays } from "lucide-react";

// function AdminDashboard() {
//   const navigate = useNavigate();
//   const [attendance, setAttendance] = useState([]);
//   const [corrections, setCorrections] = useState([]);
//   const [todayHoliday, setTodayHoliday] = useState(null);
//   const [activeEmployeeCount, setActiveEmployeeCount] = useState(0);

//   const getLocalDate = () => {
//     const today = new Date();
//     const month = String(today.getMonth() + 1).padStart(2, "0");
//     const day = String(today.getDate()).padStart(2, "0");
//     return `${today.getFullYear()}-${month}-${day}`;
//   };

//   const loadAttendance = async () => {
//     try {
//       const [attendanceRes, holidaysRes, correctionsRes, employeesRes] = await Promise.all([
//         API.get("/attendance/all"),
//         API.get("/holidays", { params: { year: new Date().getFullYear() } }),
//         API.get("/attendance/corrections"),
//         API.get("/admin/employees"),
//       ]);
//       const today = getLocalDate();
//       setAttendance((attendanceRes.data || []).filter((record) => String(record.attendance_date).slice(0, 10) === today));
//       setCorrections(correctionsRes.data || []);
//       setTodayHoliday((holidaysRes.data || []).find((holiday) => String(holiday.holiday_date).slice(0, 10) === today && Number(holiday.is_active) !== 0) || null);
//       setActiveEmployeeCount((employeesRes.data || []).filter((employee) => employee.status === "active" && employee.role === "employee").length);
//     } catch (error) {
//       console.log(error);
//     }
//   };

//   const reviewCorrection = async (id, status) => {
//     const rejection_reason = status === "Rejected" ? window.prompt("Rejection reason:") : null;
//     if (status === "Rejected" && !rejection_reason?.trim()) return;
//     try {
//       await API.put(`/attendance/corrections/${id}/status`, { status, rejection_reason });
//       await loadAttendance();
//     } catch (error) {
//       alert(error.response?.data?.message || "Failed to review correction");
//     }
//   };

//   useEffect(() => {
//     loadAttendance();

//     const refreshAttendance = () => loadAttendance();
//     socket.on("attendance-update", refreshAttendance);
//     socket.on("admin-notification", loadAttendance);

//     return () => {
//       socket.off("attendance-update", refreshAttendance);
//       socket.off("admin-notification", loadAttendance);
//     };
//   }, []);

//   const presentEmployees = new Set(attendance
//     .filter((item) => !["Absent", "Holiday"].includes(item.status))
//     .map((item) => item.user_id));
//   const presentCount = presentEmployees.size;
//   const absentCount = todayHoliday ? 0 : Math.max(0, activeEmployeeCount - presentCount);

//   return (
//     <div className="admin-page min-h-screen w-full bg-slate-950 p-0">
//       <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="mx-auto w-full max-w-[1560px]">
//         <div className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
//           <div>
//             <motion.h1 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="text-3xl font-bold text-white sm:text-4xl">
//               Admin Dashboard
//             </motion.h1>
//             <p className="mt-3 text-lg text-slate-300">Monitor employee attendance in real time.</p>
//           </div>
 
//           <div className="flex flex-wrap items-center gap-3">
//             <Notifications />
//             <button onClick={() => navigate("/admin/holidays")} className="inline-flex items-center gap-2 rounded-xl bg-amber-500/20 px-4 py-3 text-sm font-semibold text-amber-100 shadow-lg backdrop-blur-xl hover:bg-amber-500/30">
//               <CalendarDays size={18} />
//               Holiday Calendar
//             </button>
//             <button onClick={() => navigate("/admin/users")} className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-3 text-sm font-semibold text-white shadow-lg backdrop-blur-xl hover:bg-white/20">
//               <Users size={18} />
//               Manage Users
//               <ArrowRight size={18} />
//             </button>
//           </div>
//         </div>

//         <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:mb-10 lg:gap-6">
//           <motion.div whileHover={{ y: -2 }} className="hrms-stat-card rounded-3xl border border-white/20 bg-white/10 p-5 shadow-xl backdrop-blur-xl">
//             <h3 className="text-lg text-slate-300">Total Records</h3>
//             <p className="mt-3 text-3xl font-bold text-white sm:text-4xl lg:text-5xl">{attendance.length}</p>
//           </motion.div>

//           <motion.div whileHover={{ y: -2 }} className="hrms-stat-card rounded-3xl border border-green-400/30 bg-green-500/20 p-5 shadow-xl backdrop-blur-xl">
//             <h3 className="text-lg text-green-200">Present</h3>
//             <p className="mt-3 text-3xl font-bold text-green-400 sm:text-4xl lg:text-5xl">{presentCount}</p>
//           </motion.div>

//           <motion.div whileHover={{ y: -2 }} className="hrms-stat-card rounded-3xl border border-red-400/30 bg-red-500/20 p-5 shadow-xl backdrop-blur-xl">
//             <h3 className="text-lg text-red-200">Absent</h3>
//             <p className="mt-3 text-3xl font-bold text-red-400 sm:text-4xl lg:text-5xl">{absentCount}</p>
//           </motion.div>

//           <motion.div whileHover={{ y: -2 }} className="hrms-stat-card rounded-3xl border border-amber-400/30 bg-amber-500/20 p-5 shadow-xl backdrop-blur-xl">
//             <h3 className="text-lg text-amber-200">Today</h3>
//             <p className="mt-3 text-xl font-bold text-amber-100">{todayHoliday ? `Holiday: ${todayHoliday.title}` : "Working day"}</p>
//           </motion.div>
//         </div>

//         <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="overflow-x-auto rounded-3xl border border-white/20 bg-white/10 shadow-2xl backdrop-blur-xl">
//           <table className="w-full">
//             <thead className="bg-white/10">
//               <tr className="text-left text-slate-200">
//                 <th className="px-6 py-5">Employee</th>
//                 <th className="px-6 py-5">Status</th>
//                 <th className="px-6 py-5">Check In</th>
//                 <th className="px-6 py-5">Check Out</th>
//                 <th className="px-6 py-5">Working Hours</th>
//               </tr>
//             </thead>

//             <tbody>
//               {attendance.map((item, index) => (
//                 <motion.tr key={item.id} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }} whileHover={{ backgroundColor: "rgba(255,255,255,0.05)" }} className="border-t border-white/10 transition-all">
//                   <td className="px-6 py-5 font-semibold text-white">{item.name}</td>
//                   <td className="px-6 py-5"><span className={`rounded-full px-4 py-2 text-sm font-semibold ${item.status === "Present" ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>{item.status}</span></td>
//                   <td className="px-6 py-5 text-slate-300">{formatAttendanceDateTime(item.check_in)}</td>
//                   <td className="px-6 py-5 text-slate-300">{formatAttendanceDateTime(item.check_out)}</td>
//                   <td className="px-6 py-5 font-medium text-slate-300">{formatWorkingHours(item.working_hours)}</td>
//                 </motion.tr>
//               ))}
//             </tbody>
//           </table>

//           {attendance.length === 0 && <div className="py-16 text-center text-slate-400">No attendance records found.</div>}
//         </motion.div>

//         <section className="mt-8 overflow-hidden rounded-3xl border border-cyan-400/20 bg-white/5 shadow-2xl">
//           <div className="border-b border-white/10 px-6 py-5"><h2 className="text-xl font-semibold text-white">Pending Attendance Corrections</h2></div>
//           <div className="space-y-3 p-5">
//             {corrections.filter((request) => request.status === "Pending").map((request) => (
//               <div key={request.id} className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
//                 <div className="flex flex-wrap justify-between gap-2"><span className="font-semibold text-white">{request.name} · {request.department_name || "No department"}</span><span className="text-sm text-cyan-200">{request.field_name}</span></div>
//                 <p className="mt-2 text-sm text-slate-300">Date: {request.attendance_date} · Original: {request.original_value || "-"} · Requested: {request.requested_value}</p>
//                 <p className="text-sm text-slate-400">Reason: {request.reason}</p>
//                 <div className="mt-3 flex gap-2"><button onClick={() => reviewCorrection(request.id, "Approved")} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold">Approve</button><button onClick={() => reviewCorrection(request.id, "Rejected")} className="rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold">Reject</button></div>
//               </div>
//             ))}
//             {corrections.filter((request) => request.status === "Pending").length === 0 && <p className="text-sm text-slate-400">No pending correction requests.</p>}
//           </div>
//         </section>
//       </motion.div>
//     </div>
//   );
// }

// export default AdminDashboard;


import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import API from "../services/api";
import socket from "../services/socket";
import Notifications from "../components/Notifications";
import {
  formatAttendanceDateTime,
  formatWorkingHours,
} from "../utils/dateTime";

import {
  Users,
  ArrowRight,
  CalendarDays,
  ClipboardList,
  UserCheck,
  UserX,
  Clock3,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Building2,
  Search,
  CalendarCheck,
  AlertCircle,
  Sparkles,
} from "lucide-react";

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.07 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.35, ease: "easeOut" },
  },
};

function getLocalDate() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${today.getFullYear()}-${month}-${day}`;
}

function getStatusStyle(status) {
  const value = String(status || "").toLowerCase();

  if (value === "present") {
    return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";
  }

  if (value === "late") {
    return "bg-amber-500/10 text-amber-400 border-amber-500/20";
  }

  if (value === "half-day") {
    return "bg-orange-500/10 text-orange-400 border-orange-500/20";
  }

  if (value === "holiday") {
    return "bg-cyan-500/10 text-cyan-400 border-cyan-500/20";
  }

  return "bg-rose-500/10 text-rose-400 border-rose-500/20";
}

function AdminDashboard() {
  const navigate = useNavigate();

  const [attendance, setAttendance] = useState([]);
  const [corrections, setCorrections] = useState([]);
  const [todayHoliday, setTodayHoliday] = useState(null);
  const [activeEmployeeCount, setActiveEmployeeCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  const loadAttendance = useCallback(async (showRefresh = false) => {
    try {
      if (showRefresh) {
        setRefreshing(true);
      }

      const [attendanceRes, holidaysRes, correctionsRes, employeesRes] =
        await Promise.all([
          API.get("/attendance/all"),
          API.get("/holidays", {
            params: { year: new Date().getFullYear() },
          }),
          API.get("/attendance/corrections"),
          API.get("/admin/employees"),
        ]);

      const today = getLocalDate();

      const todayAttendance = (attendanceRes.data || []).filter(
        (record) =>
          String(record.attendance_date).slice(0, 10) === today
      );

      setAttendance(todayAttendance);
      setCorrections(correctionsRes.data || []);

      setTodayHoliday(
        (holidaysRes.data || []).find(
          (holiday) =>
            String(holiday.holiday_date).slice(0, 10) === today &&
            Number(holiday.is_active) !== 0
        ) || null
      );

      setActiveEmployeeCount(
        (employeesRes.data || []).filter(
          (employee) =>
            employee.status === "active" &&
            employee.role === "employee"
        ).length
      );

      setError("");
    } catch (err) {
      console.error("Dashboard loading error:", err);
      setError(
        err.response?.data?.message ||
        "Unable to load dashboard data. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const reviewCorrection = async (id, status) => {
    let rejection_reason = null;

    if (status === "Rejected") {
      rejection_reason = window.prompt("Enter rejection reason:");

      if (!rejection_reason?.trim()) return;
    }

    try {
      await API.put(`/attendance/corrections/${id}/status`, {
        status,
        rejection_reason,
      });

      await loadAttendance(true);
    } catch (err) {
      window.alert(
        err.response?.data?.message ||
        "Failed to review correction."
      );
    }
  };

  useEffect(() => {
    loadAttendance();

    const refreshAttendance = () => loadAttendance();
    const refreshAdmin = () => loadAttendance();

    socket.on("attendance-update", refreshAttendance);
    socket.on("admin-notification", refreshAdmin);

    return () => {
      socket.off("attendance-update", refreshAttendance);
      socket.off("admin-notification", refreshAdmin);
    };
  }, [loadAttendance]);

  const presentCount = useMemo(() => {
    return new Set(
      attendance
        .filter(
          (item) =>
            !["Absent", "Holiday"].includes(item.status)
        )
        .map((item) => item.user_id)
    ).size;
  }, [attendance]);

  const absentCount = todayHoliday
    ? 0
    : Math.max(0, activeEmployeeCount - presentCount);

  const pendingCorrections = useMemo(
    () => corrections.filter(
      (request) => request.status === "Pending"
    ),
    [corrections]
  );

  const filteredAttendance = useMemo(() => {
    return attendance.filter((item) =>
      String(item.name || "")
        .toLowerCase()
        .includes(search.toLowerCase())
    );
  }, [attendance, search]);

  const stats = [
    {
      title: "Total Records",
      value: attendance.length,
      subtitle: "Today's attendance",
      icon: ClipboardList,
      color: "cyan",
      iconBg: "bg-cyan-500/10",
      iconColor: "text-cyan-400",
      border: "border-cyan-500/15",
    },
    {
      title: "Present Employees",
      value: presentCount,
      subtitle: "Employees checked in",
      icon: UserCheck,
      color: "emerald",
      iconBg: "bg-emerald-500/10",
      iconColor: "text-emerald-400",
      border: "border-emerald-500/15",
    },
    {
      title: "Absent Employees",
      value: absentCount,
      subtitle: "Not marked present",
      icon: UserX,
      color: "rose",
      iconBg: "bg-rose-500/10",
      iconColor: "text-rose-400",
      border: "border-rose-500/15",
    },
    {
      title: "Pending Requests",
      value: pendingCorrections.length,
      subtitle: "Need your attention",
      icon: Clock3,
      color: "amber",
      iconBg: "bg-amber-500/10",
      iconColor: "text-amber-400",
      border: "border-amber-500/15",
    },
  ];

  return (
    <div className="admin-page min-h-screen w-full overflow-x-hidden bg-slate-950 text-white">

      <motion.main
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
      >

        {/* HEADER */}

        <motion.section
          variants={itemVariants}
          className="mb-8 flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between"
        >
          <div>
            <div className="mb-3 flex items-center gap-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-400">
                Attendance Management
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl">
              Admin Dashboard
            </h1>

            <p className="mt-2 text-sm text-slate-400 sm:text-base">
              Monitor your workforce and attendance in real time.
            </p>

            <p className="mt-3 flex items-center gap-2 text-xs text-slate-500">
              <CalendarDays size={14} />
              {new Date().toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <Notifications />

            <button
              onClick={() => loadAttendance(true)}
              disabled={refreshing}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-400/30 hover:bg-cyan-400/10 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={refreshing ? "animate-spin" : ""}
              />
              <span>Refresh</span>
            </button>

            <button
              onClick={() => navigate("/admin/holidays")}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-amber-400/20 bg-amber-500/10 px-4 py-2.5 text-sm font-semibold text-amber-300 transition-colors hover:bg-amber-500/20"
            >
              <CalendarDays size={17} />
              <span>Holidays</span>
            </button>

            <button
              onClick={() => navigate("/admin/users")}
              className="group inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-lg shadow-cyan-500/10 transition-colors hover:bg-cyan-400"
            >
              <Users size={17} />
              <span>Manage Users</span>
              <ArrowRight
                size={16}
                className="transition-transform group-hover:translate-x-1"
              />
            </button>
          </div>
        </motion.section>

        {/* ERROR STATE */}

        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm text-rose-300"
            >
              <span className="flex items-center gap-2">
                <AlertCircle size={17} />
                {error}
              </span>

              <button
                onClick={() => loadAttendance(true)}
                className="font-semibold underline underline-offset-4"
              >
                Retry
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* STAT CARDS */}

        <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

          {stats.map((stat) => {
            const Icon = stat.icon;

            return (
              <motion.div
                key={stat.title}
                variants={itemVariants}
                whileHover={{ y: -3 }}
                className={`group relative overflow-hidden rounded-2xl border ${stat.border} bg-slate-900/70 p-5 shadow-lg shadow-black/10 transition-colors hover:bg-slate-900 sm:p-6`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-400">
                      {stat.title}
                    </p>

                    <p className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                      {loading ? (
                        <span className="inline-block h-9 w-14 animate-pulse rounded-lg bg-white/10" />
                      ) : (
                        stat.value
                      )}
                    </p>

                    <p className="mt-2 text-xs text-slate-500">
                      {stat.subtitle}
                    </p>
                  </div>

                  <div className={`rounded-xl p-3 ${stat.iconBg}`}>
                    <Icon size={23} className={stat.iconColor} />
                  </div>
                </div>

                <div className="pointer-events-none absolute -bottom-12 -right-8 h-28 w-28 rounded-full bg-cyan-500/5 blur-2xl transition-all group-hover:bg-cyan-400/10" />
              </motion.div>
            );
          })}

        </section>

        {/* HOLIDAY BANNER */}

        {todayHoliday && (
          <motion.div
            variants={itemVariants}
            className="mb-8 flex flex-col gap-3 rounded-2xl border border-amber-400/20 bg-amber-500/10 p-5 sm:flex-row sm:items-center"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-300">
              <CalendarCheck size={23} />
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                Today's Holiday
              </p>
              <h2 className="mt-1 text-lg font-semibold text-white">
                {todayHoliday.title}
              </h2>
              <p className="mt-1 text-sm text-amber-200/70">
                Today is a scheduled holiday for your organization.
              </p>
            </div>
          </motion.div>
        )}

        {/* ATTENDANCE TABLE */}

        <motion.section
          variants={itemVariants}
          className="mb-8 overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60 shadow-xl shadow-black/10"
        >
          <div className="flex flex-col gap-4 border-b border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <h2 className="text-lg font-semibold text-white sm:text-xl">
                Today's Attendance
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Live employee attendance overview
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative w-full sm:w-64">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                />

                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search employee..."
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-slate-950/70 py-2.5 pl-10 pr-3 text-sm text-white outline-none transition-colors placeholder:text-slate-500 focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/10"
                />
              </div>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[760px] text-left">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.025]">
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Employee
                  </th>
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Status
                  </th>
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Check In
                  </th>
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Check Out
                  </th>
                  <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Working Hours
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-white/[0.06]">
                {filteredAttendance.map((item) => (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-white/[0.035]"
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/10 bg-cyan-400/10 text-sm font-bold text-cyan-300">
                          {item.name?.charAt(0)?.toUpperCase() || "E"}
                        </div>

                        <div>
                          <p className="font-semibold text-white">
                            {item.name || "Unknown Employee"}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Employee ID: {item.user_id}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-1.5 text-xs font-semibold ${getStatusStyle(item.status)}`}
                      >
                        {item.status || "Unknown"}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-sm text-slate-300">
                      {formatAttendanceDateTime(item.check_in)}
                    </td>

                    <td className="px-6 py-4 text-sm text-slate-300">
                      {formatAttendanceDateTime(item.check_out)}
                    </td>

                    <td className="px-6 py-4 text-sm font-medium text-slate-300">
                      {formatWorkingHours(item.working_hours)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {!loading && filteredAttendance.length === 0 && (
              <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
                <div className="mb-4 rounded-2xl bg-white/5 p-4">
                  <ClipboardList
                    size={30}
                    className="text-slate-500"
                  />
                </div>

                <h3 className="font-semibold text-white">
                  {search
                    ? "No employee found"
                    : "No attendance records yet"}
                </h3>

                <p className="mt-2 text-sm text-slate-500">
                  {search
                    ? "Try another employee name."
                    : "Attendance records will appear here when employees check in."}
                </p>
              </div>
            )}

            {loading && (
              <div className="py-12 text-center text-sm text-slate-500">
                Loading attendance...
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-5 py-4 sm:px-6">
            <p className="text-xs text-slate-500">
              Showing {filteredAttendance.length} of {attendance.length} records
            </p>

            <span className="flex items-center gap-2 text-xs text-emerald-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              Live updates enabled
            </span>
          </div>
        </motion.section>

        {/* CORRECTION REQUESTS */}

        <motion.section
          variants={itemVariants}
          className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60 shadow-xl shadow-black/10"
        >
          <div className="flex flex-col gap-3 border-b border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-white sm:text-xl">
                  Pending Attendance Corrections
                </h2>

                {pendingCorrections.length > 0 && (
                  <span className="rounded-full border border-amber-400/20 bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-amber-300">
                    {pendingCorrections.length} Pending
                  </span>
                )}
              </div>

              <p className="mt-1 text-sm text-slate-500">
                Review employee attendance modification requests.
              </p>
            </div>

            <div className="flex items-center gap-2 text-sm text-slate-400">
              <Sparkles size={16} className="text-cyan-400" />
              Admin Review
            </div>
          </div>

          <div className="space-y-3 p-4 sm:p-6">
            <AnimatePresence mode="popLayout">
              {pendingCorrections.map((request) => (
                <motion.div
                  key={request.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-xl border border-white/10 bg-slate-950/50 p-4 transition-colors hover:border-cyan-400/20 sm:p-5"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-white">
                          {request.name}
                        </h3>

                        <span className="text-slate-600">·</span>

                        <span className="flex items-center gap-1.5 text-xs text-slate-400">
                          <Building2 size={13} />
                          {request.department_name || "No department"}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2">
                        <span className="rounded-lg border border-cyan-400/15 bg-cyan-400/5 px-2.5 py-1 text-xs font-medium text-cyan-300">
                          {request.field_name}
                        </span>

                        <span className="rounded-lg border border-amber-400/15 bg-amber-400/5 px-2.5 py-1 text-xs text-amber-300">
                          Pending Review
                        </span>
                      </div>

                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-lg bg-white/[0.025] p-3">
                          <p className="text-xs text-slate-500">
                            Original Value
                          </p>
                          <p className="mt-1 break-words text-sm font-medium text-slate-300">
                            {request.original_value || "-"}
                          </p>
                        </div>

                        <div className="rounded-lg bg-cyan-400/[0.04] p-3">
                          <p className="text-xs text-cyan-400">
                            Requested Value
                          </p>
                          <p className="mt-1 break-words text-sm font-medium text-white">
                            {request.requested_value}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <CalendarDays size={14} />
                        Date: {request.attendance_date}
                      </div>

                      <p className="mt-3 break-words text-sm leading-6 text-slate-400">
                        <span className="font-medium text-slate-300">
                          Reason:
                        </span>{" "}
                        {request.reason}
                      </p>
                    </div>

                    <div className="flex shrink-0 gap-2 lg:flex-col">
                      <button
                        onClick={() =>
                          reviewCorrection(request.id, "Approved")
                        }
                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-4 py-2 text-sm font-semibold text-emerald-400 transition-colors hover:bg-emerald-500/20 lg:flex-none"
                      >
                        <CheckCircle2 size={16} />
                        Approve
                      </button>

                      <button
                        onClick={() =>
                          reviewCorrection(request.id, "Rejected")
                        }
                        className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-rose-500/20 bg-rose-500/10 px-4 py-2 text-sm font-semibold text-rose-400 transition-colors hover:bg-rose-500/20 lg:flex-none"
                      >
                        <XCircle size={16} />
                        Reject
                      </button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {!loading && pendingCorrections.length === 0 && (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <div className="mb-4 rounded-2xl bg-emerald-500/10 p-4">
                  <CheckCircle2
                    size={30}
                    className="text-emerald-400"
                  />
                </div>

                <h3 className="font-semibold text-white">
                  All caught up!
                </h3>

                <p className="mt-2 text-sm text-slate-500">
                  There are no pending attendance corrections.
                </p>
              </div>
            )}
          </div>
        </motion.section>

        {/* FOOTER */}

        <motion.footer
          variants={itemVariants}
          className="mt-6 flex flex-col items-center justify-between gap-2 border-t border-white/5 pt-5 text-center text-xs text-slate-600 sm:flex-row sm:text-left"
        >
          <p>AttendanceHub · Admin Control Center</p>
          <p>Real-time workforce monitoring</p>
        </motion.footer>

      </motion.main>
    </div>
  );
}

export default AdminDashboard;
