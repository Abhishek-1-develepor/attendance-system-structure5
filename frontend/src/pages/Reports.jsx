import { useEffect, useMemo, useState } from "react";
import API from "../services/api";
import { addDaysToIndiaDate, getIndiaDateString } from "../utils/dateTime";
import { Calendar, FileBarChart2, FileSpreadsheet, FileText, Filter, Loader2, RotateCcw } from "lucide-react";

const today = () => getIndiaDateString();
const dateOffset = (days) => addDaysToIndiaDate(new Date(), days);

const initialFilters = () => ({ startDate: today(), endDate: today(), userId: "", departmentId: "", shiftId: "", status: "" });

function Reports() {
  const [filters, setFilters] = useState(initialFilters);
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({ totalEmployees: 0, presentToday: 0, absentToday: 0, onLeaveToday: 0, averageAttendancePercentage: 0 });
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [period, setPeriod] = useState("daily");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState("");

  const loadOptions = async () => {
    const [employeesRes, departmentsRes, shiftsRes] = await Promise.all([
      API.get("/admin/employees"),
      API.get("/departments"),
      API.get("/shifts"),
    ]);
    setEmployees(employeesRes.data);
    setDepartments(departmentsRes.data);
    setShifts(shiftsRes.data);
  };

  const loadReport = async (nextFilters = filters) => {
    setLoading(true);
    setError("");
    try {
      const [reportRes, summaryRes] = await Promise.all([
        API.get("/reports", { params: nextFilters }),
        API.get("/reports/summary", { params: nextFilters }),
      ]);
      setRecords(reportRes.data);
      setSummary(summaryRes.data);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load the attendance report.");
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.all([loadOptions(), loadReport()]).catch(() => setError("Unable to load report filters."));
  }, []);

  const selectPeriod = (value) => {
    setPeriod(value);
    if (value === "daily") setFilters((current) => ({ ...current, startDate: today(), endDate: today() }));
    if (value === "weekly") setFilters((current) => ({ ...current, startDate: dateOffset(-6), endDate: today() }));
    if (value === "monthly") setFilters((current) => ({ ...current, startDate: `${today().slice(0, 8)}01`, endDate: today() }));
  };

  const updateFilter = (key, value) => setFilters((current) => ({ ...current, [key]: value }));

  const resetFilters = () => {
    const nextFilters = initialFilters();
    setFilters(nextFilters);
    setPeriod("daily");
    loadReport(nextFilters);
  };

  const download = async (type) => {
    setExporting(type);
    try {
      const response = await API.get(`/reports/export/${type}`, { params: filters, responseType: "blob" });
      const extension = type === "word" ? "docx" : type;
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement("a");
      link.href = url;
      link.download = `attendance-report.${extension}`;
      link.click();
      window.URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError.response?.data?.message || `Unable to export ${type}.`);
    } finally {
      setExporting("");
    }
  };

  const statusClass = (status) => ({ Present: "text-emerald-300 bg-emerald-500/15", Late: "text-amber-300 bg-amber-500/15", Absent: "text-rose-300 bg-rose-500/15", Leave: "text-sky-300 bg-sky-500/15", Holiday: "text-violet-300 bg-violet-500/15", "Weekly Off": "text-slate-300 bg-slate-500/15" }[status] || "text-slate-300 bg-slate-500/15");
  const summaryCards = [
    ["Total Employees", summary.totalEmployees ?? summary.overallSummary?.totalEmployees ?? 0],
    ["Present Today", summary.presentToday ?? summary.overallSummary?.presentToday ?? 0],
    ["Absent Today", summary.absentToday ?? summary.overallSummary?.absentToday ?? 0],
    ["On Leave Today", summary.onLeaveToday ?? summary.overallSummary?.onLeaveToday ?? 0],
    ["Average Attendance", `${summary.averageAttendancePercentage ?? summary.overallSummary?.averageAttendancePercentage ?? 0}%`],
  ];
  const departmentSummaryRows = Array.isArray(summary.departmentSummary) ? summary.departmentSummary : [];
  const matrixDates = useMemo(() => [...new Set(records.map((record) => record.attendance_date))].sort(), [records]);
  const matrixEmployees = useMemo(() => [...new Map(records.map((record) => [record.user_id, record])).values()], [records]);
  const matrixByKey = useMemo(() => new Map(records.map((record) => [`${record.user_id}:${record.attendance_date}`, record])), [records]);
  const matrixCode = (status) => ({ Present: "P", Absent: "A", Leave: "L", Late: "LT", "Half Day": "HD", Holiday: "H", "Weekly Off": "WO" }[status] || "-");

  return (
    <main className="min-h-screen w-full bg-gradient-to-br from-slate-950 via-slate-900 to-black p-4 text-white sm:p-6">
      <div className="mx-auto w-full max-w-7xl">
        <header className="mb-7 flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-600 shadow-xl"><FileBarChart2 size={28} /></div>
          <div><h1 className="text-3xl font-bold">Attendance Management &amp; Report</h1><p className="mt-1 text-slate-400">Review office attendance using live database records.</p></div>
        </header>

        <section className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xl">
          <div className="mb-4 flex flex-wrap gap-2">
            {[['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly'], ['custom', 'Date Range']].map(([value, label]) => <button key={value} onClick={() => selectPeriod(value)} className={`rounded-lg px-4 py-2 text-sm font-semibold ${period === value ? "bg-cyan-600 text-white" : "bg-white/10 text-slate-300 hover:bg-white/15"}`}>{label}</button>)}
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-6">
            <label className="text-sm text-slate-400">From<input type="date" value={filters.startDate} onChange={(event) => { setPeriod("custom"); updateFilter("startDate", event.target.value); }} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 p-2.5 text-white" /></label>
            <label className="text-sm text-slate-400">To<input type="date" value={filters.endDate} onChange={(event) => { setPeriod("custom"); updateFilter("endDate", event.target.value); }} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 p-2.5 text-white" /></label>
            <label className="text-sm text-slate-400">Employee<select value={filters.userId} onChange={(event) => updateFilter("userId", event.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 p-2.5 text-white"><option value="">All employees</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</select></label>
            <label className="text-sm text-slate-400">Department<select value={filters.departmentId} onChange={(event) => updateFilter("departmentId", event.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 p-2.5 text-white"><option value="">All departments</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.department_name}</option>)}</select></label>
            <label className="text-sm text-slate-400">Shift<select value={filters.shiftId} onChange={(event) => updateFilter("shiftId", event.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 p-2.5 text-white"><option value="">All shifts</option>{shifts.map((shift) => <option key={shift.id} value={shift.id}>{shift.shift_name}</option>)}</select></label>
            <label className="text-sm text-slate-400">Status<select value={filters.status} onChange={(event) => updateFilter("status", event.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 p-2.5 text-white"><option value="">All statuses</option>{["Present", "Absent", "Leave", "Late", "Half Day", "Holiday", "Weekly Off"].map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
          </div>
          <div className="mt-4 flex flex-wrap gap-3"><button onClick={() => loadReport()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2.5 font-semibold hover:bg-cyan-500 disabled:opacity-50">{loading ? <Loader2 size={17} className="animate-spin" /> : <Filter size={17} />} Apply Filter</button><button onClick={resetFilters} className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-4 py-2.5 font-semibold hover:bg-white/15"><RotateCcw size={17} /> Reset</button><button onClick={() => download("excel")} disabled={Boolean(exporting)} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 font-semibold hover:bg-emerald-500"><FileSpreadsheet size={17} /> {exporting === "excel" ? "Exporting..." : "Export Excel"}</button><button onClick={() => download("word")} disabled={Boolean(exporting)} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 font-semibold hover:bg-blue-500"><FileText size={17} /> {exporting === "word" ? "Exporting..." : "Export Word"}</button><button onClick={() => download("pdf")} disabled={Boolean(exporting)} className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 font-semibold hover:bg-rose-500"><FileText size={17} /> {exporting === "pdf" ? "Exporting..." : "Export PDF"}</button></div>
        </section>

        {error && <div className="mb-6 rounded-xl border border-rose-400/30 bg-rose-500/10 p-4 text-rose-200">{error}</div>}
        <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">{summaryCards.map(([label, value]) => <div key={label} className="rounded-2xl border border-white/10 bg-white/5 p-5"><p className="text-sm text-slate-400">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p></div>)}</section>

        {departmentSummaryRows.length > 0 && (
          <section className="mb-6 overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-2xl">
            <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
              <h2 className="font-semibold">Department Wise Summary</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-white/10 text-slate-300">
                  <tr>
                    <th className="px-4 py-3">Department</th>
                    <th className="px-4 py-3">Employees</th>
                    <th className="px-4 py-3">Present</th>
                    <th className="px-4 py-3">Late</th>
                    <th className="px-4 py-3">Absent</th>
                    <th className="px-4 py-3">Leave</th>
                    <th className="px-4 py-3">Holiday</th>
                  </tr>
                </thead>
                <tbody>
                  {departmentSummaryRows.map((row) => (
                    <tr key={row.departmentName} className="border-t border-white/10 hover:bg-white/5">
                      <td className="px-4 py-3 font-medium">{row.departmentName}</td>
                      <td className="px-4 py-3">{row.totalEmployees}</td>
                      <td className="px-4 py-3">{row.present}</td>
                      <td className="px-4 py-3">{row.late}</td>
                      <td className="px-4 py-3">{row.absent}</td>
                      <td className="px-4 py-3">{row.leave}</td>
                      <td className="px-4 py-3">{row.holiday}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <section className="mb-6 overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-2xl"><div className="flex items-center gap-3 border-b border-white/10 px-5 py-4"><h2 className="font-semibold">Office Attendance Matrix</h2><span className="text-xs text-slate-400">P Present, A Absent, L Leave, LT Late, HD Half Day, H Holiday, WO Weekly Off</span></div><div className="overflow-x-auto"><table className="min-w-full text-left text-xs"><thead className="bg-white/10 text-slate-300"><tr><th className="sticky left-0 bg-slate-900 px-4 py-3">Employee</th>{matrixDates.map((date) => <th key={date} className="whitespace-nowrap px-3 py-3">{date.slice(5)}</th>)}</tr></thead><tbody>{matrixEmployees.map((employee) => <tr key={employee.user_id} className="border-t border-white/10"><td className="sticky left-0 bg-slate-950 px-4 py-3 font-medium">{employee.name}</td>{matrixDates.map((date) => { const record = matrixByKey.get(`${employee.user_id}:${date}`); return <td key={`${employee.user_id}-${date}`} className={`px-3 py-3 text-center font-bold ${record?.status === "Holiday" ? "text-violet-300" : record?.status === "Absent" ? "text-rose-300" : "text-slate-300"}`}>{matrixCode(record?.status)}</td>; })}</tr>)}</tbody></table></div></section>

        <section className="overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-2xl"><div className="flex items-center gap-2 border-b border-white/10 px-5 py-4"><Calendar size={18} className="text-cyan-300" /><h2 className="font-semibold">Attendance Records</h2><span className="ml-auto text-sm text-slate-400">{records.length} matching records</span></div><div className="overflow-x-auto"><table className="min-w-[1500px] w-full text-left text-sm"><thead className="bg-white/10 text-slate-300"><tr>{["Employee", "Employee ID", "Department", "Date", "Check-In", "Check-Out", "Status", "Working Hours", "Late", "Early", "Overtime", "Outside Reason", "Outside Start", "Return Time", "Outside Duration", "Approval Status"].map((header) => <th key={header} className="px-4 py-3 font-semibold">{header}</th>)}</tr></thead><tbody>{loading ? <tr><td colSpan="16" className="py-14 text-center text-slate-400"><Loader2 className="mx-auto mb-2 animate-spin" />Loading report...</td></tr> : records.length === 0 ? <tr><td colSpan="16" className="py-14 text-center text-slate-400">No records match the selected filters.</td></tr> : records.map((record) => <tr key={record.id} className="border-t border-white/10 hover:bg-white/5"><td className="px-4 py-3 font-medium">{record.name}</td><td className="px-4 py-3 text-slate-300">{record.employee_id || "-"}</td><td className="px-4 py-3 text-slate-300">{record.department_name || "-"}</td><td className="px-4 py-3 text-slate-300">{record.attendance_date}</td><td className="px-4 py-3 text-slate-300">{record.check_in || "-"}</td><td className="px-4 py-3 text-slate-300">{record.check_out || "-"}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(record.status)}`}>{record.status}</span></td><td className="px-4 py-3 text-slate-300">{record.working_hours || 0}h</td><td className="px-4 py-3 text-slate-300">{record.late_minutes || 0}m</td><td className="px-4 py-3 text-slate-300">{record.early_checkout_minutes || 0}m</td><td className="px-4 py-3 text-slate-300">{record.overtime_minutes || 0}m</td><td className="px-4 py-3 text-slate-300">{(record.outside_activities || []).map((activity) => activity.reason || "Pending").join("; ") || "-"}</td><td className="px-4 py-3 text-slate-300">{(record.outside_activities || []).map((activity) => activity.started_at).join("; ") || "-"}</td><td className="px-4 py-3 text-slate-300">{(record.outside_activities || []).map((activity) => activity.returned_at || "Ongoing").join("; ") || "-"}</td><td className="px-4 py-3 text-slate-300">{(record.outside_activities || []).map((activity) => activity.duration_minutes ?? "").join("; ") || "-"}</td><td className="px-4 py-3 text-slate-300">{(record.outside_activities || []).map((activity) => activity.approval_status).join("; ") || "-"}</td></tr>)}</tbody></table></div></section>
      </div>
    </main>
  );
}

export default Reports;