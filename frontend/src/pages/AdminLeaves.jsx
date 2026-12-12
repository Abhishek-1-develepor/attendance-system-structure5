// import { useEffect, useMemo, useState } from "react";
// import { useNavigate, useSearchParams } from "react-router-dom";
// import API from "../services/api";
// import socket from "../services/socket";
// import { motion } from "framer-motion";
// import { CheckCircle2, XCircle, Eye, Loader2 } from "lucide-react";

// function AdminLeaves() {
//   const navigate = useNavigate();
//   const [searchParams] = useSearchParams();
//   const highlightId = searchParams.get("highlight");

//   const [leaves, setLeaves] = useState([]);
//   const [loading, setLoading] = useState(false);
//   const [loadError, setLoadError] = useState("");
//   const [filter, setFilter] = useState("Pending");
//   const [timeFilter, setTimeFilter] = useState("All");
//   const [search, setSearch] = useState("");
//   const [page, setPage] = useState(1);
//   const [pageSize] = useState(8);
//   const [processingId, setProcessingId] = useState(null);
//   const [toast, setToast] = useState(null);

//   const loadLeaves = async () => {
//     setLoading(true);
//     setLoadError("");
//     try {
//       const res = await API.get("/leaves/all");
//       setLeaves(res.data || []);
//     } catch (err) {
//       console.error("Failed to load leaves", err);
//       setLoadError(err.response?.data?.message || "Failed to load leave requests.");
//     } finally {
//       setLoading(false);
//     }
//   };

//   useEffect(() => {
//     loadLeaves();

//     const handleLeaveUpdate = (payload) => {
//       loadLeaves();
//       if (payload?.leaveId) {
//         const params = new URLSearchParams(window.location.search);
//         params.set("highlight", payload.leaveId);
//         navigate({ pathname: window.location.pathname, search: params.toString() }, { replace: true });
//       }
//     };
//     const refreshLeaves = () => loadLeaves();

//     socket.on("leave-update", handleLeaveUpdate);
//     socket.on("admin-notification", refreshLeaves);

//     return () => {
//       socket.off("leave-update", handleLeaveUpdate);
//       socket.off("admin-notification", refreshLeaves);
//     };
//   }, [navigate]);

//   const filtered = useMemo(() => {
//     const q = search.trim().toLowerCase();
//     const now = new Date();

//     return leaves
//       .filter((l) => (filter ? l.status === filter : true))
//       .filter((l) => {
//         if (!q) return true;
//         return (
//           (l.employee_name || "").toLowerCase().includes(q) ||
//           (l.leave_type || "").toLowerCase().includes(q)
//         );
//       })
//       .filter((l) => {
//         if (timeFilter === "All") return true;
//         const applied = new Date(l.created_at);
//         if (timeFilter === "Today") {
//           return (
//             applied.getDate() === now.getDate() &&
//             applied.getMonth() === now.getMonth() &&
//             applied.getFullYear() === now.getFullYear()
//           );
//         }
//         if (timeFilter === "This Week") {
//           const start = new Date(now);
//           start.setDate(now.getDate() - now.getDay());
//           start.setHours(0, 0, 0, 0);
//           return applied >= start;
//         }
//         if (timeFilter === "This Month") {
//           return applied.getMonth() === now.getMonth() && applied.getFullYear() === now.getFullYear();
//         }
//         return true;
//       })
//       .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
//   }, [leaves, filter, search, timeFilter]);

//   const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
//   const pageItems = filtered.slice((page - 1) * pageSize, page * pageSize);

//   useEffect(() => {
//     if (highlightId) {
//       // ensure page contains highlighted item
//       const idx = filtered.findIndex((f) => String(f.id) === String(highlightId));
//       if (idx >= 0) {
//         const newPage = Math.floor(idx / pageSize) + 1;
//         setPage(newPage);
//       }
//     }
//   }, [highlightId, filtered, pageSize]);

//   const handleApprove = async (id) => {
//     if (processingId) return;
//     if (!window.confirm("Approve this leave request?")) return;
//     setProcessingId(id);
//     try {
//       await API.put(`/leaves/${id}/status`, { status: "Approved" });
//       // update local state
//       setLeaves((prev) => prev.map((l) => (l.id === id ? { ...l, status: "Approved" } : l)));
//     } catch (err) {
//       alert(err.response?.data?.message || "Failed to approve");
//     } finally {
//       setProcessingId(null);
//     }
//   };

//   // Reject flow: open modal to collect required reason
//   const [rejectModalOpen, setRejectModalOpen] = useState(false);
//   const [rejectTargetId, setRejectTargetId] = useState(null);
//   const [rejectReason, setRejectReason] = useState("");
//   const [rejectLoading, setRejectLoading] = useState(false);

//   const openRejectModal = (id) => {
//     setRejectTargetId(id);
//     setRejectReason("");
//     setRejectModalOpen(true);
//   };

//   const closeRejectModal = () => {
//     if (rejectLoading) return; // prevent closing while submitting
//     setRejectModalOpen(false);
//     setRejectTargetId(null);
//     setRejectReason("");
//   };

//   const showToast = (message, type = "success") => {
//     setToast({ message, type });
//     setTimeout(() => setToast(null), 3500);
//   };

//   const submitReject = async () => {
//     if (!rejectTargetId) return;
//     const reason = (rejectReason || "").trim();
//     if (!reason) return;
//     setRejectLoading(true);
//     setProcessingId(rejectTargetId);
//     try {
//       // call the reject API (PUT /leaves/:id/reject with { reason })
//       await API.put(`/leaves/${rejectTargetId}/reject`, { reason });
//       // update local state optimistically
//       setLeaves((prev) => prev.map((l) => (l.id === rejectTargetId ? { ...l, status: "Rejected", rejection_reason: reason } : l)));
//       showToast("Leave rejected successfully", "success");
//       // close modal
//       setRejectModalOpen(false);
//       setRejectTargetId(null);
//       setRejectReason("");
//       // refresh list from server to ensure consistency
//       await loadLeaves();
//     } catch (err) {
//       console.error(err);
//       showToast(err.response?.data?.message || "Failed to reject", "error");
//     } finally {
//       setRejectLoading(false);
//       setProcessingId(null);
//     }
//   };


//   const viewDetails = (id) => {
//     // navigate to same page with highlight
//     navigate(`/admin/leaves?highlight=${id}`);
//   };

//   return (
//     <div className="min-h-screen w-full bg-gradient-to-br from-slate-950 via-slate-900 to-black px-4 py-6 sm:px-6 lg:px-8">
//       <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="mx-auto w-full max-w-7xl">
//         <div className="mb-8 flex items-center justify-between">
//           <div>
//             <h1 className="text-3xl font-bold text-white">Admin Leave Requests</h1>
//             <p className="text-slate-400">Approve or reject leave requests in real time.</p>
//           </div>
//           <div className="flex items-center gap-3">
//             <div className="rounded-xl bg-white/5 px-3 py-2 text-slate-200">
//               <select value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1); }} className="bg-transparent outline-none text-white">
//                 <option value="Pending">Pending</option>
//                 <option value="Approved">Approved</option>
//                 <option value="Rejected">Rejected</option>
//                 <option value="">All</option>
//               </select>
//             </div>

//             <div className="rounded-xl bg-white/5 px-3 py-2 text-slate-200">
//               <select value={timeFilter} onChange={(e) => { setTimeFilter(e.target.value); setPage(1); }} className="bg-transparent outline-none text-white">
//                 <option>All</option>
//                 <option>Today</option>
//                 <option>This Week</option>
//                 <option>This Month</option>
//               </select>
//             </div>

//             <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search employee" className="rounded-xl bg-slate-800 border border-slate-700 p-2 px-4 text-white" />

//           </div>
//         </div>

//         <div className="grid gap-4">
//           {loading && <div className="text-white">Loading...</div>}
//           {loadError && <div role="alert" className="text-red-300">{loadError}</div>}

//           {!loading && !loadError && pageItems.map((leave) => (
//             <motion.div key={leave.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={`rounded-2xl border ${String(leave.id) === String(highlightId) ? 'border-cyan-400 bg-white/5' : 'border-white/10 bg-white/3'} p-4 flex flex-col md:flex-row md:items-center md:justify-between`}>
//               <div>
//                 <h3 className="text-lg font-semibold text-white">{leave.employee_name} <span className="text-sm text-slate-400">({leave.department_name || '—'})</span></h3>
//                 <div className="text-slate-300 mt-2">{leave.leave_type} • {leave.start_date} → {leave.end_date}</div>
//                 <div className="text-slate-400 mt-2 text-sm">Reason: {leave.reason}</div>
//                 <div className="text-slate-500 mt-2 text-xs">Applied: {new Date(leave.created_at).toLocaleString()}</div>
//                 {leave.rejection_reason && <div className="text-red-300 mt-2 text-sm">Rejection reason: {leave.rejection_reason}</div>}
//               </div>

//               <div className="flex items-center gap-3 mt-4 md:mt-0">
//                 <button onClick={() => viewDetails(leave.id)} className="rounded-xl bg-white/5 px-3 py-2 text-white"> <Eye size={16} /> View</button>
//                 {leave.status === "Pending" && (
//                   <>
//                     <button onClick={() => handleApprove(leave.id)} disabled={processingId === leave.id} className="rounded-xl bg-green-600 px-4 py-2 text-white">
//                       {processingId === leave.id ? <Loader2 className="animate-spin" /> : <CheckCircle2 size={16} />} Approve
//                     </button>

//                     <button onClick={() => openRejectModal(leave.id)} disabled={processingId === leave.id} className="rounded-xl bg-red-600 px-4 py-2 text-white">
//                       {processingId === leave.id ? <Loader2 className="animate-spin" /> : <XCircle size={16} />} Reject
//                     </button>
//                   </>
//                 )}

//                 {leave.status !== "Pending" && <div className="px-3 py-2 rounded-xl bg-white/5 text-sm text-slate-300">{leave.status}</div>}

//               </div>
//             </motion.div>
//           ))}

//           {filtered.length === 0 && !loading && !loadError && <div className="text-slate-400">No leave requests found.</div>}

//           {/* Pagination */}
//           <div className="flex items-center justify-between text-slate-300">
//             <div>Page {page} of {totalPages}</div>
//             <div className="flex gap-2">
//               <button disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-xl bg-white/5 px-3 py-1">Prev</button>
//               <button disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="rounded-xl bg-white/5 px-3 py-1">Next</button>
//             </div>
//           </div>

//         </div>
//       </motion.div>

//       {/* Reject Modal */}
//       {rejectModalOpen && (
//         <div className="fixed inset-0 z-50 flex items-center justify-center">
//           <div className="absolute inset-0 bg-black/60" onClick={closeRejectModal} />
//           <div className="relative w-full max-w-2xl rounded-2xl bg-white/5 p-6 shadow-2xl backdrop-blur-lg">
//             <h3 className="text-lg font-semibold text-white">Reject Leave</h3>
//             <p className="text-sm text-slate-300 mt-1">Please provide a reason for rejecting this leave. This reason will be sent to the employee.</p>

//             <textarea required minLength={1} maxLength={2000} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Enter rejection reason" rows={6} className="mt-4 w-full rounded-lg bg-slate-900/70 p-3 text-white outline-none border border-slate-700" />

//             <div className="mt-4 flex items-center justify-end gap-3">
//               <button onClick={closeRejectModal} className="rounded-xl bg-white/5 px-4 py-2 text-slate-200">Cancel</button>
//               <button onClick={submitReject} disabled={rejectReason.trim().length === 0 || rejectLoading} className={`rounded-xl px-4 py-2 text-white ${rejectReason.trim().length === 0 || rejectLoading ? 'bg-red-600 opacity-60' : 'bg-red-600'}`}>
//                 {rejectLoading ? <Loader2 className="animate-spin" /> : <XCircle size={16} />} Reject
//               </button>
//             </div>
//           </div>
//         </div>
//       )}

//       {/* Toast */}
//       {toast && (
//         <div className={`fixed right-6 top-6 z-50 rounded-md px-4 py-2 ${toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
//           {toast.message}
//         </div>
//       )}

//     </div>
//   );
// }

// export default AdminLeaves;


import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import API from "../services/api";
import socket from "../services/socket";

import {
  CheckCircle2,
  XCircle,
  Eye,
  Loader2,
  Search,
  CalendarDays,
  Clock3,
  Users,
  RefreshCw,
  Filter,
  X,
  ChevronLeft,
  ChevronRight,
  Building2,
  FileText,
  AlertCircle,
  Check,
  CalendarCheck,
  Hourglass,
} from "lucide-react";

const PAGE_SIZE = 8;

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.06 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.3, ease: "easeOut" },
  },
};

function formatDate(date) {
  if (!date) return "—";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return date;

  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(date) {
  if (!date) return "—";

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) return "—";

  return parsed.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStatusStyle(status) {
  switch (status) {
    case "Pending":
      return "border-amber-400/20 bg-amber-400/10 text-amber-300";

    case "Approved":
      return "border-emerald-400/20 bg-emerald-400/10 text-emerald-300";

    case "Rejected":
      return "border-rose-400/20 bg-rose-400/10 text-rose-300";

    default:
      return "border-white/10 bg-white/5 text-slate-300";
  }
}

function getStatusIcon(status) {
  switch (status) {
    case "Approved":
      return CheckCircle2;
    case "Rejected":
      return XCircle;
    default:
      return Hourglass;
  }
}

function AdminLeaves() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const highlightId = searchParams.get("highlight");

  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");

  const [filter, setFilter] = useState("Pending");
  const [timeFilter, setTimeFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [processingId, setProcessingId] = useState(null);

  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectTargetId, setRejectTargetId] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectLoading, setRejectLoading] = useState(false);

  // LOAD LEAVE REQUESTS

  const loadLeaves = useCallback(async (showRefresh = false) => {
    if (showRefresh) setRefreshing(true);
    else setLoading(true);

    setLoadError("");

    try {
      const res = await API.get("/leaves/all");
      setLeaves(res.data || []);
    } catch (err) {
      console.error("Failed to load leaves:", err);

      setLoadError(
        err.response?.data?.message ||
        "Failed to load leave requests. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // TOAST NOTIFICATION

  const showToast = useCallback((message, type = "success") => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
    }

    setToast({ message, type });

    toastTimer.current = setTimeout(() => {
      setToast(null);
    }, 3500);
  }, []);

  useEffect(() => {
    loadLeaves();

    const handleLeaveUpdate = (payload) => {
      loadLeaves();

      if (payload?.leaveId) {
        const params = new URLSearchParams(window.location.search);
        params.set("highlight", payload.leaveId);

        navigate(
          {
            pathname: window.location.pathname,
            search: params.toString(),
          },
          { replace: true }
        );
      }
    };

    const refreshLeaves = () => loadLeaves();

    socket.on("leave-update", handleLeaveUpdate);
    socket.on("admin-notification", refreshLeaves);

    return () => {
      socket.off("leave-update", handleLeaveUpdate);
      socket.off("admin-notification", refreshLeaves);
    };
  }, [loadLeaves, navigate]);

  useEffect(() => {
    return () => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
      }
    };
  }, []);

  // FILTER LEAVES

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();

    return leaves
      .filter((leave) =>
        filter ? leave.status === filter : true
      )
      .filter((leave) => {
        if (!q) return true;

        return (
          (leave.employee_name || "").toLowerCase().includes(q) ||
          (leave.leave_type || "").toLowerCase().includes(q) ||
          (leave.department_name || "").toLowerCase().includes(q)
        );
      })
      .filter((leave) => {
        if (timeFilter === "All") return true;

        const applied = new Date(leave.created_at);

        if (Number.isNaN(applied.getTime())) return false;

        if (timeFilter === "Today") {
          return (
            applied.getDate() === now.getDate() &&
            applied.getMonth() === now.getMonth() &&
            applied.getFullYear() === now.getFullYear()
          );
        }

        if (timeFilter === "This Week") {
          const start = new Date(now);
          start.setDate(now.getDate() - now.getDay());
          start.setHours(0, 0, 0, 0);

          return applied >= start;
        }

        if (timeFilter === "This Month") {
          return (
            applied.getMonth() === now.getMonth() &&
            applied.getFullYear() === now.getFullYear()
          );
        }

        return true;
      })
      .sort(
        (a, b) =>
          new Date(b.created_at) - new Date(a.created_at)
      );
  }, [leaves, filter, search, timeFilter]);

  // PAGINATION

  const totalPages = Math.max(
    1,
    Math.ceil(filtered.length / PAGE_SIZE)
  );

  const pageItems = filtered.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  // HIGHLIGHT REQUEST PAGE

  useEffect(() => {
    if (!highlightId) return;

    const index = filtered.findIndex(
      (leave) => String(leave.id) === String(highlightId)
    );

    if (index >= 0) {
      setPage(Math.floor(index / PAGE_SIZE) + 1);
    }
  }, [highlightId, filtered]);

  // APPROVE LEAVE

  const handleApprove = async (id) => {
    if (processingId !== null) return;

    if (!window.confirm("Approve this leave request?")) return;

    setProcessingId(id);

    try {
      await API.put(`/leaves/${id}/status`, {
        status: "Approved",
      });

      setLeaves((prev) =>
        prev.map((leave) =>
          leave.id === id
            ? { ...leave, status: "Approved" }
            : leave
        )
      );

      showToast("Leave request approved successfully.");
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to approve leave.",
        "error"
      );
    } finally {
      setProcessingId(null);
    }
  };

  // REJECTION MODAL

  const openRejectModal = (id) => {
    setRejectTargetId(id);
    setRejectReason("");
    setRejectModalOpen(true);
  };

  const closeRejectModal = () => {
    if (rejectLoading) return;

    setRejectModalOpen(false);
    setRejectTargetId(null);
    setRejectReason("");
  };

  useEffect(() => {
    if (!rejectModalOpen) return;

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !rejectLoading) {
        closeRejectModal();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [rejectModalOpen, rejectLoading]);

  const submitReject = async () => {
    if (!rejectTargetId || rejectLoading) return;

    const reason = rejectReason.trim();

    if (!reason) return;

    setRejectLoading(true);
    setProcessingId(rejectTargetId);

    try {
      await API.put(`/leaves/${rejectTargetId}/reject`, {
        reason,
      });

      setLeaves((prev) =>
        prev.map((leave) =>
          leave.id === rejectTargetId
            ? {
                ...leave,
                status: "Rejected",
                rejection_reason: reason,
              }
            : leave
        )
      );

      setRejectModalOpen(false);
      setRejectTargetId(null);
      setRejectReason("");

      showToast("Leave request rejected successfully.");

      await loadLeaves(true);
    } catch (err) {
      showToast(
        err.response?.data?.message || "Failed to reject leave.",
        "error"
      );
    } finally {
      setRejectLoading(false);
      setProcessingId(null);
    }
  };

  // VIEW DETAILS

  const viewDetails = (id) => {
    navigate(`/admin/leaves?highlight=${id}`);
  };

  // STATISTICS

  const stats = useMemo(() => [
    {
      label: "Total Requests",
      value: leaves.length,
      icon: FileText,
      color: "text-cyan-400",
      background: "bg-cyan-400/10",
      border: "border-cyan-400/15",
    },
    {
      label: "Pending Requests",
      value: leaves.filter((l) => l.status === "Pending").length,
      icon: Clock3,
      color: "text-amber-400",
      background: "bg-amber-400/10",
      border: "border-amber-400/15",
    },
    {
      label: "Approved Requests",
      value: leaves.filter((l) => l.status === "Approved").length,
      icon: CheckCircle2,
      color: "text-emerald-400",
      background: "bg-emerald-400/10",
      border: "border-emerald-400/15",
    },
    {
      label: "Rejected Requests",
      value: leaves.filter((l) => l.status === "Rejected").length,
      icon: XCircle,
      color: "text-rose-400",
      background: "bg-rose-400/10",
      border: "border-rose-400/15",
    },
  ], [leaves]);

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-950 text-white">

      <motion.main
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
      >

        {/* PAGE HEADER */}

        <motion.section
          variants={itemVariants}
          className="mb-8 flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between"
        >
          <div>
            <div className="mb-3 flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-cyan-400" />

              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-400">
                HR Management
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-4xl">
              Leave Management
            </h1>

            <p className="mt-2 text-sm text-slate-400 sm:text-base">
              Review, manage and track employee leave applications.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => loadLeaves(true)}
              disabled={refreshing}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-400/30 hover:bg-cyan-400/10 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={refreshing ? "animate-spin" : ""}
              />
              Refresh
            </button>
          </div>
        </motion.section>

        {/* STATISTICS */}

        <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon;

            return (
              <motion.div
                key={stat.label}
                variants={itemVariants}
                whileHover={{ y: -3 }}
                className={`relative overflow-hidden rounded-2xl border ${stat.border} bg-slate-900/70 p-5 shadow-lg shadow-black/10 transition-colors hover:bg-slate-900 sm:p-6`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-400">
                      {stat.label}
                    </p>

                    <p className="mt-4 text-3xl font-bold text-white sm:text-4xl">
                      {loading ? (
                        <span className="inline-block h-9 w-12 animate-pulse rounded-lg bg-white/10" />
                      ) : stat.value}
                    </p>
                  </div>

                  <div className={`rounded-xl p-3 ${stat.background}`}>
                    <Icon size={23} className={stat.color} />
                  </div>
                </div>
              </motion.div>
            );
          })}
        </section>

        {/* FILTER TOOLBAR */}

        <motion.section
          variants={itemVariants}
          className="mb-6 rounded-2xl border border-white/10 bg-slate-900/60 p-4 shadow-lg sm:p-5"
        >
          <div className="mb-4 flex items-center gap-2">
            <Filter size={17} className="text-cyan-400" />

            <h2 className="text-sm font-semibold text-white">
              Filter Leave Requests
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[1.3fr_1fr_1fr_auto]">

            {/* SEARCH */}

            <div className="relative">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />

              <input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search employee, department..."
                className="min-h-11 w-full rounded-xl border border-white/10 bg-slate-950/70 py-2.5 pl-10 pr-3 text-sm text-white outline-none transition-colors placeholder:text-slate-500 focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/10"
              />
            </div>

            {/* STATUS FILTER */}

            <div className="relative">
              <select
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setPage(1);
                }}
                className="min-h-11 w-full appearance-none rounded-xl border border-white/10 bg-slate-950 px-4 pr-9 text-sm text-slate-200 outline-none transition-colors focus:border-cyan-400/50"
              >
                <option value="Pending">Pending Requests</option>
                <option value="Approved">Approved Requests</option>
                <option value="Rejected">Rejected Requests</option>
                <option value="">All Requests</option>
              </select>

              <Filter
                size={15}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
            </div>

            {/* DATE FILTER */}

            <div className="relative">
              <select
                value={timeFilter}
                onChange={(e) => {
                  setTimeFilter(e.target.value);
                  setPage(1);
                }}
                className="min-h-11 w-full appearance-none rounded-xl border border-white/10 bg-slate-950 px-4 pr-9 text-sm text-slate-200 outline-none transition-colors focus:border-cyan-400/50"
              >
                <option value="All">All Time</option>
                <option value="Today">Today</option>
                <option value="This Week">This Week</option>
                <option value="This Month">This Month</option>
              </select>

              <CalendarDays
                size={15}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
            </div>

            {/* RESET */}

            <button
              onClick={() => {
                setSearch("");
                setFilter("Pending");
                setTimeFilter("All");
                setPage(1);
              }}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <RefreshCw size={15} />
              Reset
            </button>
          </div>
        </motion.section>

        {/* REQUEST LIST HEADER */}

        <motion.section
          variants={itemVariants}
          className="mb-4 flex flex-wrap items-center justify-between gap-3"
        >
          <div>
            <h2 className="text-lg font-semibold text-white">
              Leave Applications
            </h2>

            <p className="mt-1 text-xs text-slate-500">
              {filtered.length} requests found
            </p>
          </div>

          <span className="flex items-center gap-2 text-xs text-emerald-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            Real-time updates enabled
          </span>
        </motion.section>

        {/* ERROR STATE */}

        <AnimatePresence>
          {loadError && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm text-rose-300"
            >
              <span className="flex items-center gap-2">
                <AlertCircle size={17} />
                {loadError}
              </span>

              <button
                onClick={() => loadLeaves(true)}
                className="font-semibold underline underline-offset-4"
              >
                Retry
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* LEAVE REQUEST CARDS */}

        <section className="space-y-4">
          {loading && (
            <div className="rounded-2xl border border-white/10 bg-slate-900/60 py-14 text-center">
              <Loader2
                size={28}
                className="mx-auto animate-spin text-cyan-400"
              />

              <p className="mt-3 text-sm text-slate-400">
                Loading leave applications...
              </p>
            </div>
          )}

          {!loading && !loadError && pageItems.length > 0 && (
            <AnimatePresence mode="popLayout">
              {pageItems.map((leave) => {
                const StatusIcon = getStatusIcon(leave.status);

                const isHighlighted =
                  String(leave.id) === String(highlightId);

                const isProcessing = processingId === leave.id;

                return (
                  <motion.article
                    key={leave.id}
                    layout
                    variants={itemVariants}
                    initial="hidden"
                    animate="visible"
                    exit={{ opacity: 0, y: -8 }}
                    className={`overflow-hidden rounded-2xl border bg-slate-900/60 p-4 shadow-lg shadow-black/5 transition-colors sm:p-5 ${
                      isHighlighted
                        ? "border-cyan-400/50 ring-1 ring-cyan-400/20"
                        : "border-white/10 hover:border-cyan-400/20"
                    }`}
                  >
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">

                      {/* EMPLOYEE INFORMATION */}

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-3">

                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-400/15 bg-cyan-400/10 text-lg font-bold text-cyan-300">
                            {leave.employee_name?.charAt(0)?.toUpperCase() || "E"}
                          </div>

                          <div className="min-w-0">
                            <h3 className="break-words font-semibold text-white sm:text-base">
                              {leave.employee_name || "Unknown Employee"}
                            </h3>

                            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                              <Building2 size={13} />
                              {leave.department_name || "No department"}
                            </p>
                          </div>

                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${getStatusStyle(leave.status)}`}
                          >
                            <StatusIcon size={13} />
                            {leave.status}
                          </span>
                        </div>

                        {/* LEAVE DETAILS */}

                        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">

                          <div className="rounded-xl border border-white/5 bg-white/[0.025] p-3">
                            <p className="flex items-center gap-2 text-xs text-slate-500">
                              <FileText size={14} />
                              Leave Type
                            </p>

                            <p className="mt-2 text-sm font-semibold text-white">
                              {leave.leave_type || "—"}
                            </p>
                          </div>

                          <div className="rounded-xl border border-white/5 bg-white/[0.025] p-3">
                            <p className="flex items-center gap-2 text-xs text-slate-500">
                              <CalendarDays size={14} />
                              Start Date
                            </p>

                            <p className="mt-2 text-sm font-semibold text-white">
                              {formatDate(leave.start_date)}
                            </p>
                          </div>

                          <div className="rounded-xl border border-white/5 bg-white/[0.025] p-3">
                            <p className="flex items-center gap-2 text-xs text-slate-500">
                              <CalendarCheck size={14} />
                              End Date
                            </p>

                            <p className="mt-2 text-sm font-semibold text-white">
                              {formatDate(leave.end_date)}
                            </p>
                          </div>
                        </div>

                        {/* REASON */}

                        <div className="mt-4 rounded-xl border border-white/5 bg-white/[0.025] p-3 sm:p-4">
                          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Reason for Leave
                          </p>

                          <p className="break-words text-sm leading-6 text-slate-300">
                            {leave.reason || "No reason provided."}
                          </p>
                        </div>

                        {/* APPLIED DATE */}

                        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <Clock3 size={14} />
                          Applied on: {formatDateTime(leave.created_at)}
                        </div>

                        {leave.rejection_reason && (
                          <div className="mt-3 rounded-xl border border-rose-500/15 bg-rose-500/5 p-3">
                            <p className="text-xs font-semibold text-rose-400">
                              Rejection Reason
                            </p>

                            <p className="mt-1 break-words text-sm text-rose-200/80">
                              {leave.rejection_reason}
                            </p>
                          </div>
                        )}
                      </div>

                      {/* ACTIONS */}

                      <div className="flex shrink-0 flex-row flex-wrap gap-2 border-t border-white/5 pt-4 lg:w-40 lg:flex-col lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">

                        <button
                          onClick={() => viewDetails(leave.id)}
                          className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-400/30 hover:bg-cyan-400/10 hover:text-cyan-300 lg:flex-none"
                        >
                          <Eye size={16} />
                          View
                        </button>

                        {leave.status === "Pending" && (
                          <>
                            <button
                              onClick={() => handleApprove(leave.id)}
                              disabled={processingId !== null}
                              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-400 transition-colors hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50 lg:flex-none"
                            >
                              {isProcessing ? (
                                <Loader2 size={16} className="animate-spin" />
                              ) : (
                                <CheckCircle2 size={16} />
                              )}
                              Approve
                            </button>

                            <button
                              onClick={() => openRejectModal(leave.id)}
                              disabled={processingId !== null}
                              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-sm font-semibold text-rose-400 transition-colors hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50 lg:flex-none"
                            >
                              <XCircle size={16} />
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          )}

          {/* EMPTY STATE */}

          {!loading && !loadError && filtered.length === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-2xl border border-white/10 bg-slate-900/60 px-4 py-14 text-center"
            >
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-400/10">
                <FileText size={28} className="text-cyan-400" />
              </div>

              <h3 className="font-semibold text-white">
                No leave requests found
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                Try changing your filters or search keywords.
              </p>
            </motion.div>
          )}
        </section>

        {/* PAGINATION */}

        {!loading && !loadError && filtered.length > 0 && (
          <div className="mt-6 flex flex-col gap-4 rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-center text-xs text-slate-500 sm:text-left">
              Showing{" "}
              <span className="font-semibold text-slate-300">
                {(page - 1) * PAGE_SIZE + 1}
              </span>
              {" - "}
              <span className="font-semibold text-slate-300">
                {Math.min(page * PAGE_SIZE, filtered.length)}
              </span>
              {" of "}
              <span className="font-semibold text-slate-300">
                {filtered.length}
              </span>
              {" requests"}
            </p>

            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-slate-300 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
              >
                <ChevronLeft size={16} />
                Previous
              </button>

              <span className="min-w-20 text-center text-sm font-medium text-slate-300">
                {page} / {totalPages}
              </span>

              <button
                onClick={() =>
                  setPage((p) => Math.min(totalPages, p + 1))
                }
                disabled={page >= totalPages}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 text-sm text-slate-300 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-30"
              >
                Next
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* FOOTER */}

        <footer className="mt-7 flex flex-col items-center justify-between gap-2 border-t border-white/5 pt-5 text-center text-xs text-slate-600 sm:flex-row sm:text-left">
          <p>AttendanceHub · Leave Management</p>
          <p>Employee leave administration</p>
        </footer>
      </motion.main>

      {/* REJECTION MODAL */}

      <AnimatePresence>
        {rejectModalOpen && (
          <motion.div
            className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) closeRejectModal();
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="reject-modal-title"
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 15, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="my-auto w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl shadow-black/40"
            >
              <div className="flex items-center justify-between border-b border-white/10 p-5 sm:p-6">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-rose-500/10 p-2.5">
                    <XCircle size={22} className="text-rose-400" />
                  </div>

                  <div>
                    <h3
                      id="reject-modal-title"
                      className="font-semibold text-white"
                    >
                      Reject Leave Request
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      Admin review action
                    </p>
                  </div>
                </div>

                <button
                  onClick={closeRejectModal}
                  disabled={rejectLoading}
                  aria-label="Close modal"
                  className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
                >
                  <X size={19} />
                </button>
              </div>

              <div className="p-5 sm:p-6">
                <p className="text-sm leading-6 text-slate-400">
                  Please provide a clear reason for rejecting this
                  leave request. The reason will be shared with the employee.
                </p>

                <label
                  htmlFor="reject-reason"
                  className="mb-2 mt-5 block text-sm font-medium text-slate-200"
                >
                  Rejection Reason
                  <span className="ml-1 text-rose-400">*</span>
                </label>

                <textarea
                  id="reject-reason"
                  required
                  minLength={1}
                  maxLength={2000}
                  rows={5}
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Explain why this leave request is being rejected..."
                  disabled={rejectLoading}
                  className="w-full resize-y rounded-xl border border-white/10 bg-slate-950/80 p-4 text-sm leading-6 text-white outline-none transition-colors placeholder:text-slate-600 focus:border-cyan-400/50 focus:ring-2 focus:ring-cyan-400/10 disabled:opacity-50"
                />

                <div className="mt-2 flex justify-between text-xs text-slate-500">
                  <span>Reason is mandatory.</span>
                  <span>{rejectReason.length}/2000</span>
                </div>

                <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                  <button
                    onClick={closeRejectModal}
                    disabled={rejectLoading}
                    className="min-h-11 rounded-xl border border-white/10 bg-white/5 px-5 text-sm font-semibold text-slate-300 transition-colors hover:bg-white/10 disabled:opacity-40"
                  >
                    Cancel
                  </button>

                  <button
                    onClick={submitReject}
                    disabled={!rejectReason.trim() || rejectLoading}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-rose-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {rejectLoading ? (
                      <>
                        <Loader2 size={17} className="animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        <XCircle size={17} />
                        Confirm Rejection
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* TOAST NOTIFICATION */}

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -15, x: 10 }}
            animate={{ opacity: 1, y: 0, x: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            role="status"
            className={`fixed right-4 top-4 z-[120] flex w-[calc(100%-2rem)] max-w-sm items-start gap-3 rounded-xl border p-4 shadow-2xl sm:right-6 sm:top-6 ${
              toast.type === "success"
                ? "border-emerald-500/20 bg-slate-900 text-emerald-300"
                : "border-rose-500/20 bg-slate-900 text-rose-300"
            }`}
          >
            {toast.type === "success" ? (
              <CheckCircle2 size={20} className="shrink-0" />
            ) : (
              <AlertCircle size={20} className="shrink-0" />
            )}

            <p className="flex-1 text-sm font-medium leading-5">
              {toast.message}
            </p>

            <button
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="shrink-0 text-slate-500 hover:text-white"
            >
              <X size={17} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}

export default AdminLeaves;
