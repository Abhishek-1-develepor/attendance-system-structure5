import { useEffect, useState } from "react";
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import API from "../services/api";
import socket from "../services/socket";
import { motion } from "framer-motion";
import {
  CalendarDays,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Send,
  Loader2,
} from "lucide-react";

function Leaves() {
  const [form, setForm] = useState({
    leave_type: "Sick",
    start_date: "",
    end_date: "",
    reason: "",
  });

  const [leaves, setLeaves] = useState([]);
  const [allLeaves, setAllLeaves] = useState([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [leavesLoading, setLeavesLoading] = useState(true);
  const [leavesError, setLeavesError] = useState("");
  const [formMessage, setFormMessage] = useState("");
  const [submittingLeave, setSubmittingLeave] = useState(false);
  const [updatingStatusId, setUpdatingStatusId] = useState(null);

  // For handling notification-driven detail view
  const [searchParams] = useSearchParams();
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState(null);

  const fetchLeaveDetails = async (id) => {
    setDetailsLoading(true);
    setDetailsError(null);
    setSelectedLeave(null);
    try {
      const res = await API.get(`/leaves/${id}`);
      setSelectedLeave(res.data);
    } catch (err) {
      console.error("Failed to fetch leave details", err);
      if (err.response && err.response.status === 404) {
        setDetailsError('Leave request not found');
      } else {
        setDetailsError(err.response?.data?.message || 'Failed to load leave details');
      }
    } finally {
      setDetailsLoading(false);
    }
  };

  const navigate = useNavigate();
  const location = useLocation();

  // Open details modal if URL contains highlight and open=1
  useEffect(() => {
    const highlight = searchParams.get('highlight');
    const openFlag = searchParams.get('open');
    if (highlight && openFlag) {
      // fetch details and open modal
      fetchLeaveDetails(highlight);
      setDetailsOpen(true);

      // Remove query params immediately replacing current history entry so Back doesn't reopen modal
      navigate(location.pathname, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const loadLeaves = async () => {
    setLeavesLoading(true);
    setLeavesError("");
    try {
      const user = JSON.parse(localStorage.getItem("user") || "{}");

      setIsAdmin(user.role === "admin");

      const myLeavesRes = await API.get("/leaves/my");
      setLeaves(myLeavesRes.data || []);

      if (user.role === "admin") {
        const adminLeavesRes = await API.get("/leaves/all");
        setAllLeaves(adminLeavesRes.data || []);
      }
    } catch (error) {
      console.error(error);
      setLeavesError(error.response?.data?.message || "Failed to load leave requests.");
    } finally {
      setLeavesLoading(false);
    }
  };

  useEffect(() => {
    loadLeaves();

    const refreshLeaves = () => loadLeaves();
    socket.on("leave-update", refreshLeaves);
    socket.on("admin-notification", refreshLeaves);
    socket.on("notification", refreshLeaves);

    return () => {
      socket.off("leave-update", refreshLeaves);
      socket.off("admin-notification", refreshLeaves);
      socket.off("notification", refreshLeaves);
    };
  }, []);

  const submitLeave = async (e) => {
    e.preventDefault();

    if (submittingLeave) return;

    if (form.end_date < form.start_date) {
      setFormMessage("End date cannot be before start date.");
      return;
    }

    setSubmittingLeave(true);
    setFormMessage("");

    try {
      await API.post("/leaves", form);

      setFormMessage("Leave request submitted.");

      setForm({
        leave_type: "Sick",
        start_date: "",
        end_date: "",
        reason: "",
      });

      loadLeaves();
    } catch (error) {
      setFormMessage(error.response?.data?.message || "Failed to submit leave.");
    } finally {
      setSubmittingLeave(false);
    }
  };

  const updateStatus = async (id, status) => {
    if (updatingStatusId) return;

    let payload = { status };

    if (status === "Rejected") {
      const reason = window.prompt("Enter a rejection reason for the employee:");
      if (reason === null) return;
      if (!reason.trim()) {
        setFormMessage("A rejection reason is required.");
        return;
      }
      payload.rejection_reason = reason.trim();
    }

    setUpdatingStatusId(id);
    setFormMessage("");

    try {
      await API.put(`/leaves/${id}/status`, payload);
      loadLeaves();
    } catch (error) {
      alert(error.response?.data?.message || "Failed to update leave");
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const statusBadge = (status) => {
    switch (status) {
      case "Approved":
        return "bg-green-500/20 text-green-400";
      case "Rejected":
        return "bg-red-500/20 text-red-400";
      default:
        return "bg-yellow-500/20 text-yellow-400";
    }
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-slate-950 via-slate-900 to-black p-4 sm:p-6">

      <motion.div
        initial={{ opacity: 0, y: 35 }}
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto w-full max-w-7xl"
      >

        {/* Header */}

        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:mb-10">

          <div className="h-16 w-16 rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 flex items-center justify-center shadow-xl">
            <CalendarDays className="text-white" size={34} />
          </div>

          <div>
            <h1 className="text-3xl font-bold text-white sm:text-4xl">
              Leave Management
            </h1>

            <p className="text-slate-400">
              Apply for leave and track approval status.
            </p>
          </div>

        </div>

        {/* Apply Form */}

        <motion.form
          whileHover={{ scale: 1.01 }}
          onSubmit={submitLeave}
          className="rounded-3xl border border-white/10 bg-white/5 p-5 shadow-2xl backdrop-blur-xl sm:p-8"
        >

          <h2 className="text-2xl text-white font-bold mb-6">
            Apply Leave
          </h2>

          <div className="grid gap-5 md:grid-cols-2">

            <input
              required
              maxLength={50}
              value={form.leave_type}
              onChange={(e) =>
                setForm({
                  ...form,
                  leave_type: e.target.value,
                })
              }
              placeholder="Leave Type"
              className="rounded-xl bg-slate-800 border border-slate-700 p-4 text-white outline-none focus:border-blue-500"
            />

            <input
              type="date"
              required
              value={form.start_date}
              onChange={(e) =>
                setForm({
                  ...form,
                  start_date: e.target.value,
                })
              }
              className="rounded-xl bg-slate-800 border border-slate-700 p-4 text-white"
            />

            <input
              type="date"
              required
              min={form.start_date || undefined}
              value={form.end_date}
              onChange={(e) =>
                setForm({
                  ...form,
                  end_date: e.target.value,
                })
              }
              className="rounded-xl bg-slate-800 border border-slate-700 p-4 text-white"
            />

            <textarea
              required
              minLength={1}
              rows={4}
              value={form.reason}
              onChange={(e) =>
                setForm({
                  ...form,
                  reason: e.target.value,
                })
              }
              placeholder="Reason"
              className="rounded-xl bg-slate-800 border border-slate-700 p-4 text-white md:col-span-2 resize-none"
            />

          </div>

          <motion.button
            type="submit"
            disabled={submittingLeave}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            className="mt-6 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-6 py-3 text-sm font-semibold text-white transition hover:scale-105 sm:px-8 sm:text-base"
          >
            {submittingLeave ? (
              <>
                <Loader2 className="animate-spin" size={18} />
                Submitting...
              </>
            ) : (
              <>
                <Send size={18} />
                Apply Leave
              </>
            )}
          </motion.button>

          {formMessage && <p role="status" className="mt-3 text-sm text-slate-200">{formMessage}</p>}

        </motion.form>

        {/* Leave History */}

        <div className="mt-10 sm:mt-12">

          <h2 className="mb-6 text-2xl font-bold text-white sm:text-3xl">
            Your Leave History
          </h2>

          {leavesLoading && <p className="text-slate-300">Loading leave history...</p>}
          {leavesError && <p role="alert" className="mb-4 text-sm text-red-300">{leavesError}</p>}
          <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">

            {!leavesLoading && !leavesError && leaves.map((leave, index) => (

              <motion.div
                key={leave.id}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.08 }}
                whileHover={{
                  scale: 1.02,
                  y: -5,
                }}
                className="rounded-2xl bg-white/5 border border-white/10 backdrop-blur-lg p-6"
              >

                <div className="flex justify-between items-center">

                  <h3 className="text-xl font-bold text-white">
                    {leave.leave_type}
                  </h3>

                  <span
                    className={`px-3 py-1 rounded-full text-sm font-semibold ${statusBadge(
                      leave.status
                    )}`}
                  >
                    {leave.status}
                  </span>

                </div>

                <p className="text-slate-300 mt-4">
                  {leave.start_date} → {leave.end_date}
                </p>
                {leave.rejection_reason && <p className="mt-3 text-sm text-red-300">Rejection reason: {leave.rejection_reason}</p>}

              </motion.div>

            ))}

          </div>

        </div>

        {/* Details Modal (openable from notification) */}
        {detailsOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center">
            <div className="absolute inset-0 bg-black/60" onClick={() => { setDetailsOpen(false); navigate(location.pathname, { replace: true }); }} />
            <div className="relative w-full max-w-2xl rounded-2xl bg-white/5 p-6 shadow-2xl backdrop-blur-lg">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-white">Leave Details</h3>
                  <p className="text-sm text-slate-300">Details for the selected leave request</p>
                </div>
                <div>
                  <button onClick={() => { setDetailsOpen(false); navigate(location.pathname, { replace: true }); }} className="text-slate-300">Close</button>
                </div>
              </div>

              <div className="mt-4">
                {detailsLoading && <div className="text-white">Loading...</div>}
                {detailsError && <div className="rounded-md bg-red-700/10 border border-red-600 p-3 text-red-300">{detailsError}</div>}

                {selectedLeave && (
                  <div className="space-y-3">
                    <div className="text-white text-lg font-semibold">{selectedLeave.leave_type}</div>
                    <div className="text-slate-300">Start: {selectedLeave.start_date}</div>
                    <div className="text-slate-300">End: {selectedLeave.end_date}</div>
                    <div className="text-slate-300">Status: <span className={`ml-2 px-2 py-1 rounded ${statusBadge(selectedLeave.status)}`}>{selectedLeave.status}</span></div>
                    <div className="text-slate-300">Applied: {new Date(selectedLeave.created_at).toLocaleString()}</div>

                    {selectedLeave.rejection_reason && (
                      <div className="mt-4 rounded-lg border border-red-600 bg-red-900/30 p-3">
                        <div className="text-red-200 font-semibold">Rejection Reason</div>
                        <div className="text-red-100 mt-2">{selectedLeave.rejection_reason}</div>
                      </div>
                    )}

                    <div className="mt-4 text-slate-400">Reason: {selectedLeave.reason}</div>
                  </div>
                )}

              </div>
            </div>
          </div>
        )}

        {/* Admin */}

        {isAdmin && (

          <div className="mt-12 sm:mt-16">

            <div className="flex items-center gap-3 mb-6">

              <ShieldCheck className="text-blue-400" />

              <h2 className="text-2xl font-bold text-white sm:text-3xl">
                Admin Leave Dashboard
              </h2>

            </div>

            <div className="space-y-5">

              {!leavesLoading && !leavesError && allLeaves.map((leave, index) => (

                <motion.div
                  key={leave.id}
                  initial={{ opacity: 0, x: -30 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className="flex flex-col gap-5 rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-xl sm:p-6 lg:flex-row lg:items-center lg:justify-between"
                >

                  <div>

                    <h3 className="text-xl text-white font-bold">
                      {leave.employee_name}
                    </h3>

                    <p className="text-slate-400">
                      {leave.leave_type}
                    </p>
                    {leave.rejection_reason && <p className="mt-2 text-sm text-red-300">Rejection reason: {leave.rejection_reason}</p>}

                    <span
                      className={`inline-block mt-3 px-3 py-1 rounded-full ${statusBadge(
                        leave.status
                      )}`}
                    >
                      {leave.status}
                    </span>

                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:gap-4">

                    {leave.status === "Pending" && <><motion.button
                      disabled={updatingStatusId === leave.id}
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() =>
                        updateStatus(
                          leave.id,
                          "Approved"
                        )
                      }
                      className="flex items-center gap-2 rounded-xl bg-green-600 px-5 py-3 text-white hover:bg-green-700 transition"
                    >
                      {updatingStatusId === leave.id ? (
                        <Loader2 className="animate-spin" size={18} />
                      ) : (
                        <CheckCircle2 size={18} />
                      )}
                      {updatingStatusId === leave.id ? "Approving..." : "Approve"}
                    </motion.button>

                    <motion.button
                      disabled={updatingStatusId === leave.id}
                      whileHover={{ scale: 1.03 }}
                      whileTap={{ scale: 0.96 }}
                      onClick={() =>
                        updateStatus(
                          leave.id,
                          "Rejected"
                        )
                      }
                      className="flex items-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-white hover:bg-red-700 transition"
                    >
                      {updatingStatusId === leave.id ? (
                        <Loader2 className="animate-spin" size={18} />
                      ) : (
                        <XCircle size={18} />
                      )}
                      {updatingStatusId === leave.id ? "Rejecting..." : "Reject"}
                    </motion.button>
                    </>}

                  </div>

                </motion.div>

              ))}

            </div>

          </div>

        )}

      </motion.div>

    </div>
  );
}

export default Leaves;