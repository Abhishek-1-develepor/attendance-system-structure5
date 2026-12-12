// import { useEffect, useMemo, useState } from "react";
// import API from "../services/api";

// const today = new Date().toISOString().slice(0, 10);
// const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

// function BarList({ rows, labelKey, valueKey }) {
//   const max = Math.max(1, ...rows.map((row) => Number(row[valueKey] || 0)));
//   return <div className="space-y-3">{rows.map((row) => <div key={String(row[labelKey])}><div className="mb-1 flex justify-between text-xs text-slate-300"><span>{String(row[labelKey])}</span><strong>{row[valueKey] || 0}</strong></div><div className="h-2 rounded bg-slate-800"><div className="h-2 rounded bg-cyan-400" style={{ width: `${Math.min(100, Number(row[valueKey] || 0) / max * 100)}%` }} /></div></div>)}</div>;
// }

// function Analytics() {
//   const [analytics, setAnalytics] = useState({ statusBreakdown: [], departmentPerformance: [], monthlyTrends: [], weeklyTrends: [], dailyTrends: [], range: {} });
//   const [startDate, setStartDate] = useState(thirtyDaysAgo);
//   const [endDate, setEndDate] = useState(today);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState("");

//   useEffect(() => {
//     setLoading(true);
//     API.get("/analytics", { params: { startDate, endDate } })
//       .then((res) => setAnalytics(res.data || {}))
//       .catch((err) => setError(err.response?.data?.message || "Unable to load analytics."))
//       .finally(() => setLoading(false));
//   }, [startDate, endDate]);

//   const totals = useMemo(() => analytics.statusBreakdown.reduce((result, row) => ({ ...result, [row.status]: Number(row.count || 0) }), {}), [analytics.statusBreakdown]);
//   return (
//     <div className="min-h-screen bg-slate-950 p-4 text-white sm:p-6">
//       <div className="mx-auto max-w-6xl">
//         <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-3xl font-bold">HR Analytics</h1><p className="mt-1 text-sm text-slate-400">Database-driven attendance metrics for the selected period.</p></div><div className="flex gap-2"><label className="text-xs text-slate-400">From<input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="mt-1 block rounded bg-slate-900 p-2 text-sm text-white" /></label><label className="text-xs text-slate-400">To<input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} className="mt-1 block rounded bg-slate-900 p-2 text-sm text-white" /></label></div></div>
//         {error && <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-red-300">{error}</p>}
//         {loading && <p className="mb-4 text-slate-400">Loading analytics...</p>}
//         <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Present", totals.Present], ["Late", totals.Late], ["Absent", totals.Absent], ["Holiday", totals.Holiday]].map(([label, value]) => <div key={label} className="rounded-xl border border-white/10 bg-white/5 p-4"><p className="text-sm text-slate-400">{label}</p><p className="mt-1 text-2xl font-bold">{value || 0}</p></div>)}</div>
//         <div className="grid gap-4 md:grid-cols-2">
//           <div className="rounded-2xl border border-white/10 bg-white/5 p-4"><h2 className="mb-4 text-xl font-semibold">Department statistics</h2><BarList rows={analytics.departmentPerformance} labelKey="department_name" valueKey="attendance_count" />{analytics.departmentPerformance.map((row) => <p key={`detail-${row.department_name}`} className="mt-3 text-xs text-slate-400">{row.department_name}: {row.late_count || 0} late · {row.absent_count || 0} absent · {row.overtime_hours || 0}h overtime</p>)}</div>
//           <div className="rounded-2xl border border-white/10 bg-white/5 p-4"><h2 className="mb-4 text-xl font-semibold">Weekly attendance</h2><BarList rows={analytics.weeklyTrends} labelKey="week_start" valueKey="total" /></div>
//           <div className="rounded-2xl border border-white/10 bg-white/5 p-4 md:col-span-2"><h2 className="mb-4 text-xl font-semibold">Daily attendance and overtime</h2><BarList rows={analytics.dailyTrends} labelKey="date" valueKey="total" />{analytics.dailyTrends.map((row) => <p key={`daily-${row.date}`} className="mt-2 text-xs text-slate-400">{row.date}: {row.late_count || 0} late · {row.absent_count || 0} absent · {row.overtime_hours || 0}h overtime</p>)}</div>
//           <div className="rounded-2xl border border-white/10 bg-white/5 p-4 md:col-span-2"><h2 className="mb-4 text-xl font-semibold">Monthly trends</h2><BarList rows={analytics.monthlyTrends} labelKey="month" valueKey="count" /></div>
//         </div>
//       </div>
//     </div>
//   );
// }

// export default Analytics;


import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  CalendarDays,
  TrendingUp,
  Clock3,
  UserCheck,
  UserX,
  Palmtree,
  Building2,
  BarChart3,
  RefreshCw,
  AlertCircle,
  CalendarRange,
  Timer,
} from "lucide-react";
import API from "../services/api";

// Local date helper (avoids UTC date mismatch)
const getLocalDate = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const today = getLocalDate();
const thirtyDaysAgo = getLocalDate(
  new Date(Date.now() - 30 * 86400000)
);

const INITIAL_ANALYTICS = {
  statusBreakdown: [],
  departmentPerformance: [],
  monthlyTrends: [],
  weeklyTrends: [],
  dailyTrends: [],
  range: {},
};

const formatNumber = (value) =>
  Number(value || 0).toLocaleString("en-IN");

const formatHours = (value) =>
  `${Number(value || 0).toFixed(1)}h`;

const formatDate = (value) => {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const cardAnimation = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0 },
};

function SectionCard({ title, subtitle, icon: Icon, children, className = "" }) {
  return (
    <motion.section
      variants={cardAnimation}
      className={`min-w-0 rounded-2xl border border-slate-800/90 bg-slate-900/70 p-4 shadow-lg shadow-black/10 backdrop-blur-sm sm:p-5 ${className}`}
    >
      <div className="mb-5 flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/15 bg-cyan-400/10 text-cyan-400">
          <Icon size={19} />
        </div>

        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-white sm:text-base">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
      </div>

      {children}
    </motion.section>
  );
}

function EmptyState({ message = "No data available for this period." }) {
  return (
    <div className="flex min-h-36 flex-col items-center justify-center rounded-xl border border-dashed border-slate-700/80 bg-slate-950/40 px-4 text-center">
      <BarChart3 size={25} className="mb-2 text-slate-600" />
      <p className="text-sm text-slate-400">{message}</p>
    </div>
  );
}

function BarList({ rows = [], labelKey, valueKey, formatValue = formatNumber }) {
  const max = Math.max(
    1,
    ...rows.map((row) => Number(row[valueKey] || 0))
  );

  if (!rows.length) return <EmptyState />;

  return (
    <div className="space-y-4">
      {rows.map((row, index) => {
        const value = Number(row[valueKey] || 0);
        const percentage = Math.min(100, (value / max) * 100);

        return (
          <div key={`${row[labelKey]}-${index}`} className="min-w-0">
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="min-w-0 truncate text-xs font-medium text-slate-300">
                {String(row[labelKey] || "—")}
              </span>

              <span className="shrink-0 text-xs font-semibold tabular-nums text-white">
                {formatValue(value)}
              </span>
            </div>

            <div
              className="h-2 overflow-hidden rounded-full bg-slate-800"
              role="progressbar"
              aria-valuenow={Math.round(percentage)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${percentage}%` }}
                transition={{
                  duration: 0.8,
                  delay: index * 0.04,
                  ease: "easeOut",
                }}
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-cyan-300"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function MetricCard({ title, value, subtitle, icon: Icon, accent }) {
  return (
    <motion.div
      variants={cardAnimation}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.2 }}
      className="relative min-w-0 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-lg shadow-black/10 sm:p-5"
    >
      <div
        className={`absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-[0.08] blur-2xl ${accent}`}
      />

      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-400 sm:text-sm">
            {title}
          </p>

          <p className="mt-3 text-2xl font-bold tracking-tight text-white sm:text-3xl">
            {formatNumber(value)}
          </p>

          <p className="mt-2 text-[11px] text-slate-500 sm:text-xs">
            {subtitle}
          </p>
        </div>

        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/5 bg-slate-800 text-cyan-400">
          <Icon size={21} />
        </div>
      </div>
    </motion.div>
  );
}

function DetailList({ rows = [], type = "daily" }) {
  if (!rows.length) return <EmptyState />;

  return (
    <div className="space-y-2">
      {rows.map((row, index) => {
        const label =
          type === "daily"
            ? formatDate(row.date)
            : row.department_name || "Unknown department";

        return (
          <div
            key={`${label}-${index}`}
            className="flex flex-col gap-3 rounded-xl border border-slate-800/80 bg-slate-950/50 p-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <p className="text-xs font-medium text-slate-300">{label}</p>

            <div className="flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-slate-400">
              <span className="flex items-center gap-1.5">
                <Clock3 size={13} className="text-amber-400" />
                {formatNumber(row.late_count)} late
              </span>

              <span className="flex items-center gap-1.5">
                <UserX size={13} className="text-rose-400" />
                {formatNumber(row.absent_count)} absent
              </span>

              <span className="flex items-center gap-1.5">
                <Timer size={13} className="text-cyan-400" />
                {formatHours(row.overtime_hours)} overtime
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-5 animate-pulse">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-32 rounded-2xl border border-slate-800 bg-slate-900"
          />
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-64 rounded-2xl border border-slate-800 bg-slate-900"
          />
        ))}
      </div>
    </div>
  );
}

function Analytics() {
  const [analytics, setAnalytics] = useState(INITIAL_ANALYTICS);
  const [startDate, setStartDate] = useState(thirtyDaysAgo);
  const [endDate, setEndDate] = useState(today);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    const loadAnalytics = async () => {
      if (startDate > endDate) {
        setError("Start date cannot be later than end date.");
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const res = await API.get("/analytics", {
          params: { startDate, endDate },
          signal: controller.signal,
        });

        const data = res.data || {};

        setAnalytics({
          statusBreakdown: Array.isArray(data.statusBreakdown)
            ? data.statusBreakdown
            : [],
          departmentPerformance: Array.isArray(data.departmentPerformance)
            ? data.departmentPerformance
            : [],
          monthlyTrends: Array.isArray(data.monthlyTrends)
            ? data.monthlyTrends
            : [],
          weeklyTrends: Array.isArray(data.weeklyTrends)
            ? data.weeklyTrends
            : [],
          dailyTrends: Array.isArray(data.dailyTrends)
            ? data.dailyTrends
            : [],
          range: data.range || {},
        });
      } catch (err) {
        if (err.code === "ERR_CANCELED" || controller.signal.aborted) {
          return;
        }

        setError(
          err.response?.data?.message || "Unable to load analytics."
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadAnalytics();

    return () => controller.abort();
  }, [startDate, endDate]);

  const totals = useMemo(() => {
    return analytics.statusBreakdown.reduce((result, row) => {
      result[row.status] = Number(row.count || 0);
      return result;
    }, {});
  }, [analytics.statusBreakdown]);

  const totalAttendance = useMemo(
    () =>
      analytics.statusBreakdown.reduce(
        (sum, row) => sum + Number(row.count || 0),
        0
      ),
    [analytics.statusBreakdown]
  );

  const attendanceRate = totalAttendance
    ? Math.round(
        ((Number(totals.Present || 0) + Number(totals.Late || 0)) /
          totalAttendance) *
          100
      )
    : 0;

  const handleRefresh = () => {
    // Changing the date range triggers the existing data-loading effect.
    // This state update is only a refresh trigger.
    setStartDate((current) => current);
    setError("");
  };

  return (
    <div className="min-h-screen min-w-0 bg-slate-950 px-3 py-5 text-white sm:px-6 sm:py-7 lg:px-8">
      <div className="mx-auto w-full max-w-7xl">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between"
        >
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-cyan-400">
              <Activity size={15} />
              <span>WORKFORCE OVERVIEW</span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              HR Analytics
            </h1>

            <p className="mt-2 max-w-xl text-xs leading-5 text-slate-400 sm:text-sm">
              Monitor attendance performance, department activity and
              workforce trends from one place.
            </p>
          </div>

          {/* Date filters */}
          <div className="flex w-full flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-3 sm:flex-row sm:items-end sm:p-4 xl:w-auto">
            <div className="flex items-center gap-2 text-xs text-slate-400 sm:hidden">
              <CalendarRange size={15} className="text-cyan-400" />
              Select date range
            </div>

            <label className="min-w-0 flex-1 text-xs text-slate-400">
              From date
              <div className="relative mt-1.5">
                <CalendarDays
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cyan-400"
                />
                <input
                  type="date"
                  value={startDate}
                  max={endDate || today}
                  onChange={(event) => setStartDate(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-2 text-sm text-white outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/10"
                />
              </div>
            </label>

            <label className="min-w-0 flex-1 text-xs text-slate-400">
              To date
              <div className="relative mt-1.5">
                <CalendarDays
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cyan-400"
                />
                <input
                  type="date"
                  value={endDate}
                  min={startDate}
                  max={today}
                  onChange={(event) => setEndDate(event.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-2 text-sm text-white outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/10"
                />
              </div>
            </label>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading}
              aria-label="Refresh analytics"
              className="flex h-[42px] items-center justify-center gap-2 rounded-xl border border-cyan-400/20 bg-cyan-400/10 px-4 text-sm font-medium text-cyan-300 transition hover:bg-cyan-400/20 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                size={15}
                className={loading ? "animate-spin" : ""}
              />
              <span>Refresh</span>
            </button>
          </div>
        </motion.div>

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-3 rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm text-rose-300"
          >
            <AlertCircle size={19} className="mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Unable to display analytics</p>
              <p className="mt-1 text-xs text-rose-200/80">{error}</p>
            </div>
          </div>
        )}

        {loading ? (
          <LoadingSkeleton />
        ) : (
          <>
            {/* KPI cards */}
            <motion.div
              initial="hidden"
              animate="visible"
              variants={{
                hidden: {},
                visible: {
                  transition: { staggerChildren: 0.07 },
                },
              }}
              className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4"
            >
              <MetricCard
                title="Present"
                value={totals.Present}
                subtitle="Present attendance records"
                icon={UserCheck}
                accent="bg-emerald-400"
              />

              <MetricCard
                title="Late"
                value={totals.Late}
                subtitle="Late attendance records"
                icon={Clock3}
                accent="bg-amber-400"
              />

              <MetricCard
                title="Absent"
                value={totals.Absent}
                subtitle="Absent attendance records"
                icon={UserX}
                accent="bg-rose-400"
              />

              <MetricCard
                title="Holiday"
                value={totals.Holiday}
                subtitle="Holiday attendance records"
                icon={Palmtree}
                accent="bg-violet-400"
              />
            </motion.div>

            {/* Performance overview */}
            <motion.div
              initial="hidden"
              animate="visible"
              variants={{
                hidden: {},
                visible: {
                  transition: { staggerChildren: 0.08 },
                },
              }}
              className="mb-5 grid gap-4 md:grid-cols-3"
            >
              <div className="rounded-2xl border border-cyan-400/15 bg-gradient-to-br from-cyan-400/10 to-slate-900 p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-400">
                    Attendance rate
                  </p>
                  <TrendingUp size={18} className="text-cyan-400" />
                </div>

                <p className="mt-3 text-3xl font-bold text-white">
                  {attendanceRate}%
                </p>

                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${attendanceRate}%` }}
                    transition={{ duration: 0.8 }}
                    className="h-full rounded-full bg-cyan-400"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
                <p className="text-xs font-medium text-slate-400">
                  Total records
                </p>
                <p className="mt-3 text-3xl font-bold text-white">
                  {formatNumber(totalAttendance)}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Selected date range
                </p>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
                <p className="text-xs font-medium text-slate-400">
                  Reporting period
                </p>
                <p className="mt-3 text-lg font-bold text-white">
                  {formatDate(startDate)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  To {formatDate(endDate)}
                </p>
              </div>
            </motion.div>

            {/* Analytics sections */}
            <motion.div
              initial="hidden"
              animate="visible"
              variants={{
                hidden: {},
                visible: {
                  transition: { staggerChildren: 0.08 },
                },
              }}
              className="grid min-w-0 gap-4 md:grid-cols-2"
            >
              <SectionCard
                title="Department statistics"
                subtitle="Attendance count by department"
                icon={Building2}
              >
                <BarList
                  rows={analytics.departmentPerformance}
                  labelKey="department_name"
                  valueKey="attendance_count"
                />
              </SectionCard>

              <SectionCard
                title="Weekly attendance"
                subtitle="Attendance records by week"
                icon={CalendarRange}
              >
                <BarList
                  rows={analytics.weeklyTrends}
                  labelKey="week_start"
                  valueKey="total"
                />
              </SectionCard>

              <SectionCard
                title="Department performance details"
                subtitle="Late arrivals, absences and overtime"
                icon={Building2}
                className="md:col-span-2"
              >
                <DetailList
                  rows={analytics.departmentPerformance}
                  type="department"
                />
              </SectionCard>

              <SectionCard
                title="Daily attendance"
                subtitle="Day-wise attendance records"
                icon={Activity}
                className="md:col-span-2"
              >
                <BarList
                  rows={analytics.dailyTrends}
                  labelKey="date"
                  valueKey="total"
                />

                {analytics.dailyTrends.length > 0 && (
                  <div className="mt-5 border-t border-slate-800 pt-4">
                    <h3 className="mb-3 text-xs font-semibold text-slate-300">
                      Daily performance details
                    </h3>
                    <DetailList rows={analytics.dailyTrends} />
                  </div>
                )}
              </SectionCard>

              <SectionCard
                title="Monthly trends"
                subtitle="Monthly attendance overview"
                icon={TrendingUp}
                className="md:col-span-2"
              >
                <BarList
                  rows={analytics.monthlyTrends}
                  labelKey="month"
                  valueKey="count"
                />
              </SectionCard>
            </motion.div>

            <p className="mt-6 text-center text-[11px] text-slate-600">
              Analytics are based on the selected date range and available
              database records.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default Analytics;
