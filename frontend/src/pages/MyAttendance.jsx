import { useCallback, useEffect, useState } from "react";
import API from "../services/api";
import { motion } from "framer-motion";
import {
  CalendarDays,
  Clock3,
  LogIn,
  LogOut,
  Loader2,
} from "lucide-react";
import {
  formatAttendanceDate,
  formatAttendanceDateTime,
  formatWorkingHours,
} from "../utils/dateTime";

function MyAttendance() {
  const [records, setRecords] = useState([]);
  const [correctionRequests, setCorrectionRequests] = useState([]);
  const [correctionFor, setCorrectionFor] = useState(null);
  const [correctionForm, setCorrectionForm] = useState({ field_name: "check_in", requested_value: "", reason: "" });
  const [correctionMessage, setCorrectionMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [submittingCorrection, setSubmittingCorrection] = useState(false);
  const [monthRecords, setMonthRecords] = useState([]);
  const [monthSummary, setMonthSummary] = useState(null);

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const monthStart = `${today.slice(0, 7)}-01`;

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [attendanceResponse, correctionsResponse, reportResponse] = await Promise.all([
        API.get("/attendance/my"),
        API.get("/attendance/corrections/my"),
        API.get("/reports/my", { params: { startDate: monthStart, endDate: today } }),
      ]);
      setRecords(Array.isArray(attendanceResponse.data) ? attendanceResponse.data : []);
      setCorrectionRequests(correctionsResponse.data || []);
      setMonthRecords(reportResponse.data.records || []);
      setMonthSummary(reportResponse.data.summary || null);
    } catch (error) {
      setLoadError(error.response?.data?.message || "Unable to load attendance and correction requests.");
    } finally {
      setLoading(false);
    }
  }, [monthStart, today]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  const formatCorrectionInput = (value) => {
    if (!value) return "";
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
      ? ""
      : new Date(parsed.getTime() - parsed.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };

  const openCorrection = (record) => {
    setCorrectionFor(record.id);
    setCorrectionMessage("");
    setCorrectionForm({ field_name: "check_in", requested_value: formatCorrectionInput(record.check_in), reason: "" });
  };

  const submitCorrection = async (event) => {
    event.preventDefault();
    if (submittingCorrection || !correctionFor) return;
    setSubmittingCorrection(true);
    setCorrectionMessage("");
    try {
      await API.post("/attendance/corrections", { attendance_id: correctionFor, ...correctionForm });
      setCorrectionMessage("Correction request submitted.");
      setCorrectionFor(null);
      await loadAttendance();
    } catch (error) {
      setCorrectionMessage(error.response?.data?.message || "Unable to submit correction request.");
    } finally {
      setSubmittingCorrection(false);
    }
  };

  const selectedCorrectionRecord = records.find((record) => String(record.id) === String(correctionFor));
  const totalHours = records.reduce(
    (sum, item) => sum + (Number(item.working_hours) || 0),
    0
  );
  const todayAttendance = monthRecords.find((record) => record.attendance_date === today);
  const todayStatus = todayAttendance?.check_out
    ? "Checked Out"
    : todayAttendance?.check_in
      ? "Working"
      : todayAttendance?.status || "Not Checked In";
  const olderRecords = records.filter((record) => String(record.attendance_date).slice(0, 10) < monthStart);
  const displayRecords = [...monthRecords, ...olderRecords].sort((first, second) => (
    String(second.attendance_date).localeCompare(String(first.attendance_date))
  ));
  const monthlyMetrics = [
    ["Working Days", monthSummary?.totalWorkingDays],
    ["Present", monthSummary?.presentDays],
    ["Absent", monthSummary?.absentDays],
    ["Leave", monthSummary?.leaveDays],
    ["Late", monthSummary?.lateDays],
    ["Half Day", monthSummary?.halfDays],
    ["Holiday", monthSummary?.holidayDays],
  ];

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-slate-950 via-slate-900 to-black p-4 sm:p-6">

      <motion.div
        initial={{ opacity: 0, y: 35 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="mx-auto w-full max-w-7xl"
      >

        {/* Header */}

        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:mb-10">

          <div className="h-16 w-16 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 flex items-center justify-center shadow-xl">
            <CalendarDays className="text-white" size={34} />
          </div>

          {loading && <p className="mb-4 text-slate-300">Loading attendance...</p>}
          {loadError && <p role="alert" className="mb-4 text-sm text-red-300">{loadError}</p>}
          {correctionMessage && <p role="status" className="mb-4 text-sm text-slate-200">{correctionMessage}</p>}

          <div>
            <h1 className="text-3xl font-bold text-white sm:text-4xl">
              My Attendance
            </h1>

            <p className="text-slate-400">
              View your attendance history and working hours.
            </p>
          </div>

        </div>

        {/* Summary */}

        <section className="mb-8 rounded-3xl border border-white/10 bg-white/5 p-5 shadow-xl backdrop-blur-xl sm:p-6">
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-white">Today</h2>
            <p className="text-sm text-slate-400">{formatAttendanceDate(today)}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["Status", todayStatus],
              ["Check-in", formatAttendanceDateTime(todayAttendance?.check_in)],
              ["Check-out", formatAttendanceDateTime(todayAttendance?.check_out)],
              ["Working hours", formatWorkingHours(todayAttendance?.working_hours || 0)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-white/10 bg-slate-900/60 p-4">
                <span className="text-sm text-slate-400">{label}</span>
                <strong className="mt-2 block text-lg text-white">{value}</strong>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-8">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div><h2 className="text-xl font-semibold text-white">Monthly attendance</h2><p className="text-sm text-slate-400">{monthStart} to {today}</p></div>
            <span className="text-sm text-slate-400">Attendance {monthSummary?.attendancePercentage ?? 0}% · {formatWorkingHours(monthSummary?.totalWorkingHours ?? 0)} total</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {monthlyMetrics.map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <span className="text-sm text-slate-400">{label}</span>
                <strong className="mt-2 block text-2xl text-white">{value ?? 0}</strong>
              </div>
            ))}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <span className="text-sm text-slate-400">Average working hours</span>
              <strong className="mt-2 block text-2xl text-white">{formatWorkingHours(monthSummary?.averageWorkingHours ?? 0)}</strong>
            </div>
          </div>
          <div className="mt-3 rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="mb-3 flex items-center gap-2 text-sm text-slate-300"><Clock3 size={17} />Lifetime recorded working hours</div>
            <strong className="text-xl text-white">{formatWorkingHours(totalHours)}</strong>
          </div>
        </section>

        {/* Attendance Table */}

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="overflow-hidden rounded-3xl border border-white/10 bg-white/5 shadow-2xl backdrop-blur-xl"
        >

          <div className="overflow-x-auto">

            <table className="min-w-full">

              <thead className="bg-white/10">

                <tr className="text-left text-slate-200">

                  <th className="px-6 py-4">
                    Date
                  </th>

                  <th className="px-6 py-4">
                    Check In
                  </th>

                  <th className="px-6 py-4">
                    Check Out
                  </th>

                  <th className="px-6 py-4">
                    Working Hours
                  </th>

                  <th className="px-6 py-4">
                    Status
                  </th>

                  <th className="px-6 py-4">
                    Outside Office
                  </th>
                  <th className="px-6 py-4">Correction</th>

                </tr>

              </thead>

              <tbody>

                {displayRecords.length > 0 ? (

                  displayRecords.map((item, index) => (

                    <motion.tr
                      key={item.id}
                      initial={{
                        opacity: 0,
                        x: -20,
                      }}
                      animate={{
                        opacity: 1,
                        x: 0,
                      }}
                      transition={{
                        delay: index * 0.05,
                      }}
                      whileHover={{
                        backgroundColor:
                          "rgba(255,255,255,0.05)",
                      }}
                      className="border-t border-white/10"
                    >

                      <td className="px-6 py-4 text-white font-medium">
                        {formatAttendanceDate(item.attendance_date)}
                      </td>

                      <td className="px-6 py-4">

                        <span className="inline-flex items-center gap-2 rounded-full bg-green-500/20 px-3 py-1 text-green-400">

                          <LogIn size={16} />

                          {formatAttendanceDateTime(item.check_in)}

                        </span>

                      </td>

                      <td className="px-6 py-4">

                        <span className="inline-flex items-center gap-2 rounded-full bg-red-500/20 px-3 py-1 text-red-400">

                          <LogOut size={16} />

                          {formatAttendanceDateTime(item.check_out)}

                        </span>

                      </td>

                      <td className="px-6 py-4">

                        <span className="rounded-full bg-blue-500/20 px-3 py-1 text-blue-400 font-semibold">

                          {formatWorkingHours(item.working_hours)}

                        </span>

                      </td>

                      <td className="px-6 py-4">
                        <span className="rounded-full bg-white/10 px-3 py-1 text-sm text-slate-200">
                          {item.status || "Present"}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-sm text-slate-300">
                        {(item.outside_activities || []).length > 0
                          ? item.outside_activities.map((activity) => `${activity.reason || "Reason pending"} · ${activity.status} · ${activity.duration_minutes ?? "ongoing"}m`).join("; ")
                          : "-"}
                      </td>

                      <td className="px-6 py-4">
                        {Number.isInteger(Number(item.id)) && !String(item.id).startsWith("absent-") && <button type="button" onClick={() => openCorrection(item)} className="rounded-lg bg-cyan-500/20 px-3 py-2 text-xs font-semibold text-cyan-200">Request correction</button>}
                        {correctionRequests.filter((request) => String(request.attendance_id) === String(item.id)).map((request) => <p key={request.id} className="mt-2 text-xs text-slate-400">{request.field_name}: {request.status}{request.rejection_reason ? ` · ${request.rejection_reason}` : ""}</p>)}
                      </td>

                    </motion.tr>

                  ))

                ) : !loading && !loadError ? (

                  <tr>

                    <td
                      colSpan={7}
                      className="py-10 text-center text-slate-400"
                    >
                      No attendance records found.
                    </td>

                  </tr>

                ) : null}

              </tbody>

            </table>

          </div>

          {correctionFor && (
            <form onSubmit={submitCorrection} className="border-t border-white/10 bg-slate-900/60 p-5">
              <h2 className="text-lg font-semibold text-white">Request attendance correction</h2>
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                <select value={correctionForm.field_name} onChange={(event) => {
                  const fieldName = event.target.value;
                  setCorrectionForm((current) => ({
                    ...current,
                    field_name: fieldName,
                    requested_value: formatCorrectionInput(selectedCorrectionRecord?.[fieldName]),
                  }));
                }} className="rounded-lg border border-white/10 bg-slate-950 p-3 text-white">
                  <option value="check_in">Check-In</option>
                  <option value="check_out">Check-Out</option>
                </select>
                <input type="datetime-local" required value={correctionForm.requested_value} onChange={(event) => setCorrectionForm((current) => ({ ...current, requested_value: event.target.value }))} className="rounded-lg border border-white/10 bg-slate-950 p-3 text-white" />
                <input required minLength={3} value={correctionForm.reason} onChange={(event) => setCorrectionForm((current) => ({ ...current, reason: event.target.value }))} placeholder="Reason" className="rounded-lg border border-white/10 bg-slate-950 p-3 text-white" />
              </div>
              <div className="mt-3 flex gap-3"><button type="submit" disabled={submittingCorrection} className="flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 font-semibold text-white disabled:opacity-60">{submittingCorrection && <Loader2 size={16} className="animate-spin" />}Submit</button><button type="button" disabled={submittingCorrection} onClick={() => setCorrectionFor(null)} className="rounded-lg bg-white/10 px-4 py-2 text-white disabled:opacity-60">Cancel</button></div>
            </form>
          )}

        </motion.div>

      </motion.div>

    </div>
  );
}

export default MyAttendance;