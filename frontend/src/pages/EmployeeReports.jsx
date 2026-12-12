import { useCallback, useEffect, useState } from "react";
import API from "../services/api";
import { BarChart3, CalendarDays, Clock3, Loader2, RotateCcw } from "lucide-react";

const localDateString = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getRange = (period) => {
  const now = new Date();
  const endDate = localDateString(now);
  if (period === "last-month") {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { startDate: localDateString(start), endDate: localDateString(end) };
  }
  if (period === "last-3-months") {
    const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    return { startDate: localDateString(start), endDate };
  }
  if (period === "custom") return null;
  return { startDate: localDateString(new Date(now.getFullYear(), now.getMonth(), 1)), endDate };
};

const formatTime = (value) => {
  if (!value) return "—";
  const time = new Date(String(value).replace(" ", "T"));
  return Number.isNaN(time.getTime())
    ? String(value).slice(11, 16) || String(value)
    : time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const statusStyle = {
  Present: "bg-emerald-500/15 text-emerald-300",
  Late: "bg-amber-500/15 text-amber-300",
  Absent: "bg-rose-500/15 text-rose-300",
  Leave: "bg-sky-500/15 text-sky-300",
  Holiday: "bg-violet-500/15 text-violet-300",
  "Weekly Off": "bg-slate-500/15 text-slate-300",
  "Half Day": "bg-orange-500/15 text-orange-300",
};

const metricCards = [
  ["Total working days", "totalWorkingDays", CalendarDays, "text-cyan-300"],
  ["Present days", "presentDays", BarChart3, "text-emerald-300"],
  ["Absent days", "absentDays", CalendarDays, "text-rose-300"],
  ["Leave taken", "leaveDays", CalendarDays, "text-sky-300"],
  ["Late days", "lateDays", Clock3, "text-amber-300"],
  ["Half days", "halfDays", Clock3, "text-orange-300"],
  ["Holidays", "holidayDays", CalendarDays, "text-violet-300"],
];

function EmployeeReports() {
  const [period, setPeriod] = useState("this-month");
  const [dates, setDates] = useState(() => getRange("this-month"));
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadReport = useCallback(async (range) => {
    setLoading(true);
    setError("");
    try {
      const response = await API.get("/reports/my", { params: range });
      setRecords(response.data.records || []);
      setSummary(response.data.summary || null);
    } catch (requestError) {
      setRecords([]);
      setSummary(null);
      setError(requestError.response?.data?.message || "Unable to load your attendance report.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReport(getRange("this-month"));
  }, [loadReport]);

  const selectPeriod = (value) => {
    setPeriod(value);
    if (value === "custom") return;
    const range = getRange(value);
    setDates(range);
    loadReport(range);
  };

  const applyCustomRange = (event) => {
    event.preventDefault();
    if (!dates?.startDate || !dates?.endDate || dates.startDate > dates.endDate) {
      setError("Choose a valid start and end date.");
      return;
    }
    loadReport(dates);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-black p-4 text-white sm:p-6">
      <div className="mx-auto w-full max-w-7xl">
        <header className="mb-7 flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-600 shadow-xl"><BarChart3 size={27} /></div>
          <div>
            <h1 className="text-3xl font-bold">My Attendance Report</h1>
            <p className="mt-1 text-slate-400">Your attendance history and working hours for the selected period.</p>
          </div>
        </header>

        <section className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xl">
          <div className="mb-4 flex flex-wrap gap-2">
            {[["this-month", "This Month"], ["last-month", "Last Month"], ["last-3-months", "Last 3 Months"], ["custom", "Custom Date Range"]].map(([value, label]) => (
              <button key={value} type="button" onClick={() => selectPeriod(value)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${period === value ? "bg-cyan-600 text-white" : "bg-white/10 text-slate-300 hover:bg-white/15"}`}>
                {label}
              </button>
            ))}
          </div>
          {period === "custom" && (
            <form onSubmit={applyCustomRange} className="flex flex-col items-end gap-3 sm:flex-row">
              <label className="w-full text-sm text-slate-400 sm:w-auto">From
                <input type="date" required value={dates?.startDate || ""} onChange={(event) => setDates((current) => ({ ...current, startDate: event.target.value }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-slate-950/70 p-2.5 text-white" />
              </label>
              <label className="w-full text-sm text-slate-400 sm:w-auto">To
                <input type="date" required value={dates?.endDate || ""} onChange={(event) => setDates((current) => ({ ...current, endDate: event.target.value }))} className="mt-1 block w-full rounded-lg border border-white/10 bg-slate-950/70 p-2.5 text-white" />
              </label>
              <button type="submit" disabled={loading} className="rounded-lg bg-cyan-600 px-4 py-2.5 font-semibold hover:bg-cyan-500 disabled:opacity-50">Apply range</button>
            </form>
          )}
        </section>

        {error && (
          <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/25 bg-rose-500/10 p-4 text-rose-200">
            <span>{error}</span>
            <button type="button" onClick={() => loadReport(dates)} className="inline-flex items-center gap-2 rounded-lg bg-rose-500/15 px-3 py-2 text-sm font-semibold"><RotateCcw size={15} />Retry</button>
          </div>
        )}

        {loading ? (
          <div className="flex min-h-64 items-center justify-center gap-3 text-slate-300"><Loader2 className="animate-spin" size={22} />Loading your report…</div>
        ) : summary ? (
          <>
            <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {metricCards.map(([label, key, Icon, color]) => (
                <div key={key} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                  <div className="flex items-center justify-between"><span className="text-sm text-slate-400">{label}</span><Icon className={color} size={19} /></div>
                  <strong className="mt-3 block text-3xl text-white">{summary[key] ?? 0}</strong>
                </div>
              ))}
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="flex items-center justify-between"><span className="text-sm text-slate-400">Attendance percentage</span><BarChart3 className="text-cyan-300" size={19} /></div>
                <strong className="mt-3 block text-3xl text-white">{summary.attendancePercentage ?? 0}%</strong>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="flex items-center justify-between"><span className="text-sm text-slate-400">Total working hours</span><Clock3 className="text-indigo-300" size={19} /></div>
                <strong className="mt-3 block text-3xl text-white">{summary.totalWorkingHours ?? 0}h</strong>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <div className="flex items-center justify-between"><span className="text-sm text-slate-400">Average working hours</span><Clock3 className="text-violet-300" size={19} /></div>
                <strong className="mt-3 block text-3xl text-white">{summary.averageWorkingHours ?? 0}h</strong>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-2xl backdrop-blur-xl">
              <div className="border-b border-white/10 px-5 py-4"><h2 className="font-semibold text-white">Date-wise attendance</h2></div>
              {records.length ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-white/5 text-slate-300"><tr>
                      {["Date", "Check-in", "Check-out", "Working Hours", "Status", "Punctuality"].map((label) => <th key={label} className="whitespace-nowrap px-5 py-3 font-medium">{label}</th>)}
                    </tr></thead>
                    <tbody className="divide-y divide-white/5">
                      {records.map((record) => <tr key={`${record.attendance_date}-${record.user_id}`} className="text-slate-300">
                        <td className="whitespace-nowrap px-5 py-3">{record.attendance_date}</td>
                        <td className="whitespace-nowrap px-5 py-3">{formatTime(record.check_in)}</td>
                        <td className="whitespace-nowrap px-5 py-3">{formatTime(record.check_out)}</td>
                        <td className="whitespace-nowrap px-5 py-3">{Number(record.working_hours || 0).toFixed(2)}h</td>
                        <td className="whitespace-nowrap px-5 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle[record.status] || "bg-slate-500/15 text-slate-300"}`}>{record.status}</span></td>
                        <td className="whitespace-nowrap px-5 py-3">{record.status === "Late" ? <span className="text-amber-300">Late</span> : record.status === "Present" && record.check_in ? <span className="text-emerald-300">On Time</span> : "—"}</td>
                      </tr>)}
                    </tbody>
                  </table>
                </div>
              ) : <p className="p-8 text-center text-slate-400">No attendance records found for this date range.</p>}
            </section>
          </>
        ) : !error ? <p className="rounded-xl border border-white/10 bg-white/5 p-8 text-center text-slate-400">No report data is available for this date range.</p> : null}
      </div>
    </div>
  );
}

export default EmployeeReports;
