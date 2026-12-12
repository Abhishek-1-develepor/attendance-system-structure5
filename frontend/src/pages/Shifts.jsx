import { useEffect, useState } from "react";
import API from "../services/api";
import { Pencil, Trash2 } from "lucide-react";

function Shifts() {
  const [shifts, setShifts] = useState([]);
  const [form, setForm] = useState({ shift_name: "", start_time: "09:00", end_time: "18:00", description: "" });
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadShifts = async () => {
    try {
      setLoading(true);
      const res = await API.get("/shifts");
      setShifts(res.data || []);
      setError("");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load shifts.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadShifts(); }, []);

  const resetForm = () => {
    setForm({ shift_name: "", start_time: "09:00", end_time: "18:00", description: "" });
    setEditingId(null);
  };

  const saveShift = async (e) => {
    e.preventDefault();
    if (saving) return;
    try {
      setSaving(true);
      setError("");
      setMessage("");
      if (editingId) {
        await API.put(`/shifts/${editingId}`, form);
        setMessage("Shift updated.");
      } else {
        await API.post("/shifts", form);
        setMessage("Shift created.");
      }
      resetForm();
      await loadShifts();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save shift.");
    } finally {
      setSaving(false);
    }
  };

  const editShift = (shift) => {
    setEditingId(shift.id);
    setForm({
      shift_name: shift.shift_name || "",
      start_time: String(shift.start_time || "").slice(0, 5),
      end_time: String(shift.end_time || "").slice(0, 5),
      description: shift.description || "",
    });
  };

  const deleteShift = async (shift) => {
    if (!window.confirm(`Delete the "${shift.shift_name}" shift?`)) return;
    try {
      setError("");
      setMessage("");
      await API.delete(`/shifts/${shift.id}`);
      if (editingId === shift.id) resetForm();
      setMessage("Shift deleted.");
      await loadShifts();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to delete shift.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 p-6 text-white">
      <div className="mx-auto max-w-6xl">
        <h1 className="mb-6 text-3xl font-bold">Shift Management</h1>
        {error && <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-red-300">{error}</p>}
        {message && <p role="status" className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-300">{message}</p>}
        <form onSubmit={saveShift} className="mb-8 rounded-2xl border border-white/10 bg-white/10 p-6">
          <div className="grid gap-4 md:grid-cols-2">
            <input required className="rounded-xl border border-slate-700 bg-slate-900 p-3" placeholder="Shift Name" value={form.shift_name} onChange={(e) => setForm({ ...form, shift_name: e.target.value })} />
            <input required type="time" className="rounded-xl border border-slate-700 bg-slate-900 p-3" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
            <input required type="time" className="rounded-xl border border-slate-700 bg-slate-900 p-3" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
            <textarea className="rounded-xl border border-slate-700 bg-slate-900 p-3 md:col-span-2" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div className="mt-5 flex gap-3">
            <button disabled={saving} className="rounded-xl bg-emerald-600 px-4 py-2 disabled:opacity-60">{saving ? "Saving..." : editingId ? "Update Shift" : "Save Shift"}</button>
            {editingId && <button type="button" onClick={resetForm} className="rounded-xl border border-white/10 px-4 py-2">Cancel</button>}
          </div>
        </form>
        <div className="grid gap-4 md:grid-cols-2">
          {loading ? <p className="text-slate-400">Loading shifts...</p> : shifts.map((shift) => (
            <div key={shift.id} className="rounded-2xl border border-white/10 bg-white/10 p-4">
              <h3 className="font-semibold">{shift.shift_name}</h3>
              <p className="text-sm text-slate-300">{String(shift.start_time).slice(0, 5)} - {String(shift.end_time).slice(0, 5)}</p>
              <p className="text-sm text-slate-400">{shift.description}</p>
              <div className="mt-4 flex gap-2">
                <button onClick={() => editShift(shift)} className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-3 py-2 text-sm"><Pencil size={15} /> Edit</button>
                <button onClick={() => deleteShift(shift)} className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3 py-2 text-sm"><Trash2 size={15} /> Delete</button>
              </div>
            </div>
          ))}
          {!loading && shifts.length === 0 && <p className="text-slate-400">No shifts found.</p>}
        </div>
      </div>
    </div>
  );
}

export default Shifts;
