import { useEffect, useMemo, useState } from "react";
import API from "../services/api";
import { motion } from "framer-motion";
import { CalendarDays, Edit3, Search, Trash2, PlusCircle } from "lucide-react";

function Holidays() {
  const [holidays, setHolidays] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [isEditing, setIsEditing] = useState(false);
  const [selectedHolidayId, setSelectedHolidayId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    title: "",
    holiday_date: "",
    holiday_type: "Company",
    description: "",
    is_national: 0,
    is_company: 1,
    is_active: 1,
  });

  const holidayTypes = ["All", "National", "Festival", "Company", "Weekly Off"];
  const loadHolidays = async (year = selectedYear) => {
    try {
      setLoading(true);
      const res = await API.get("/holidays", { params: { year } });
      setHolidays(res.data || []);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load holidays.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHolidays(selectedYear);
  }, [selectedYear]);

  const filteredHolidays = useMemo(() => {
    return holidays.filter((holiday) => {
      const matchesSearch = `${holiday.title || ""} ${holiday.description || ""}`.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType = typeFilter === "All" || holiday.holiday_type === typeFilter;
      const matchesStatus = statusFilter === "All" || String(holiday.is_active) === String(statusFilter === "Active" ? 1 : 0);
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [holidays, searchTerm, typeFilter, statusFilter]);

  const resetForm = () => {
    setForm({
      title: "",
      holiday_date: "",
      holiday_type: "Company",
      description: "",
      is_national: 0,
      is_company: 1,
      is_active: 1,
    });
    setIsEditing(false);
    setSelectedHolidayId(null);
  };

  const saveHoliday = async (e) => {
    e.preventDefault();
    if (saving) return;

    try {
      setSaving(true);
      setError("");
      setMessage("");
      const successMessage = isEditing ? "Holiday updated." : "Holiday created.";
      const payload = {
        ...form,
        is_national: form.holiday_type === "National" ? 1 : 0,
        is_company: form.holiday_type === "Company" ? 1 : 0,
      };

      if (isEditing && selectedHolidayId) {
        await API.put(`/holidays/${selectedHolidayId}`, payload);
      } else {
        await API.post("/holidays", payload);
      }

      resetForm();
      setMessage(successMessage);
      await loadHolidays(selectedYear);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save holiday.");
    } finally {
      setSaving(false);
    }
  };

  const editHoliday = (holiday) => {
    setIsEditing(true);
    setSelectedHolidayId(holiday.id);
    setForm({
      title: holiday.title || "",
      holiday_date: holiday.holiday_date || "",
      holiday_type: holiday.holiday_type || "Company",
      description: holiday.description || "",
      is_national: holiday.is_national ? 1 : 0,
      is_company: holiday.is_company ? 1 : 0,
      is_active: holiday.is_active !== 0 ? 1 : 0,
    });
  };

  const deleteHoliday = async (id) => {
    if (!window.confirm("Delete this holiday?")) return;

    try {
      setError("");
      setMessage("");
      await API.delete(`/holidays/${id}`);
      if (selectedHolidayId === id) resetForm();
      setMessage("Holiday deleted.");
      await loadHolidays(selectedYear);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to delete holiday.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 p-4 text-white sm:p-6">
      <div className="mx-auto max-w-7xl">
        {error && <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-red-300">{error}</p>}
        {message && <p role="status" className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-300">{message}</p>}
        <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-3 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500">
                <CalendarDays size={22} />
              </div>
              <div>
                <h1 className="text-3xl font-bold">Holiday Calendar</h1>
                <p className="text-sm text-slate-400">Manage company holidays, festivals, national days, and weekly offs.</p>
              </div>
            </div>
          </div>

          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => { resetForm(); }}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-3 font-semibold"
          >
            <PlusCircle size={18} />
            Add Holiday
          </motion.button>
        </div>

        <div className="mb-8 rounded-3xl border border-white/10 bg-white/10 p-4 shadow-2xl backdrop-blur-xl sm:p-6">
          <div className="grid gap-4 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search holidays"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/70 py-3 pl-10 pr-4 text-white outline-none focus:border-cyan-500"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-3 text-white outline-none focus:border-cyan-500"
            >
              {holidayTypes.map((option) => (
                <option key={option} value={option}>{option === "All" ? "All Types" : option}</option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-3 text-white outline-none focus:border-cyan-500"
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>

            <label className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-sm text-slate-300">
              Year
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="min-w-20 bg-transparent py-1 text-white outline-none"
              >
                {[selectedYear - 1, selectedYear, selectedYear + 1, selectedYear + 2].map((year) => (
                  <option key={year} value={year}>{year}</option>
                ))}
              </select>
            </label>
          </div>

          <form onSubmit={saveHoliday} className="mt-6 grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-slate-900/40 p-4">
              <label className="mb-2 block text-sm text-slate-300">Holiday Name</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-3 text-white outline-none focus:border-cyan-500"
                placeholder="Holiday Name"
              />
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/40 p-4">
              <label className="mb-2 block text-sm text-slate-300">Holiday Date</label>
              <input
                required
                type="date"
                value={form.holiday_date}
                onChange={(e) => setForm({ ...form, holiday_date: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-3 text-white outline-none focus:border-cyan-500"
              />
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/40 p-4">
              <label className="mb-2 block text-sm text-slate-300">Holiday Type</label>
              <select
                value={form.holiday_type}
                onChange={(e) => setForm({ ...form, holiday_type: e.target.value })}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-3 text-white outline-none focus:border-cyan-500"
              >
                <option value="National">National</option>
                <option value="Festival">Festival</option>
                <option value="Company">Company</option>
                <option value="Weekly Off">Weekly Off</option>
              </select>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/40 p-4">
              <label className="mb-2 block text-sm text-slate-300">Active Status</label>
              <label className="mt-2 flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-3 text-sm text-slate-300">
                <input
                  type="checkbox"
                  checked={Number(form.is_active) === 1}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked ? 1 : 0 })}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900"
                />
                Active holiday
              </label>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/40 p-4 lg:col-span-2">
              <label className="mb-2 block text-sm text-slate-300">Description</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="min-h-28 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-3 text-white outline-none focus:border-cyan-500"
                placeholder="Add notes or description"
              />
            </div>

            <div className="flex items-center gap-3 lg:col-span-2">
              <motion.button disabled={saving} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} type="submit" className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-3 font-semibold disabled:opacity-60">
                {saving ? "Saving..." : isEditing ? "Update Holiday" : "Save Holiday"}
              </motion.button>
              {isEditing && (
                <button type="button" onClick={resetForm} className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 font-semibold text-slate-300">
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        {loading && <p className="mb-4 text-slate-400">Loading holidays...</p>}
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredHolidays.map((holiday) => (
            <motion.div key={holiday.id} whileHover={{ scale: 1.01 }} className="rounded-3xl border border-white/10 bg-white/10 p-5 shadow-xl backdrop-blur-xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-white">{holiday.title}</h3>
                  <p className="mt-1 text-sm text-slate-400">{holiday.holiday_date}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${Number(holiday.is_active) === 0 ? "bg-red-500/20 text-red-300" : "bg-emerald-500/20 text-emerald-300"}`}>
                  {Number(holiday.is_active) === 0 ? "Inactive" : "Active"}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <p className="text-sm text-slate-300">{holiday.holiday_type || "Company"}</p>
                {String(holiday.description || "").includes("[Auto India]") && (
                  <span className="rounded-full bg-cyan-500/15 px-2 py-1 text-xs font-semibold text-cyan-200">Auto India</span>
                )}
              </div>
              <p className="mt-2 text-sm text-slate-400">{holiday.description || "No description provided."}</p>

              <div className="mt-4 flex gap-2">
                <button onClick={() => editHoliday(holiday)} className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-sm text-cyan-200">
                  <Edit3 size={16} />
                  Edit
                </button>
                <button onClick={() => deleteHoliday(holiday.id)} className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">
                  <Trash2 size={16} />
                  Delete
                </button>
              </div>
            </motion.div>
          ))}
        </div>

        {!loading && filteredHolidays.length === 0 && (
          <div className="mt-6 rounded-2xl border border-dashed border-white/10 bg-white/5 p-8 text-center text-slate-400">
            No holidays found for the selected filters.
          </div>
        )}
      </div>
    </div>
  );
}

export default Holidays;
