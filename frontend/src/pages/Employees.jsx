import { useEffect, useMemo, useState } from "react";
import API from "../services/api";
import { Search, UserPlus, Pencil, RefreshCw } from "lucide-react";

const DEFAULT_ADMIN_EMAIL = import.meta.env.VITE_DEFAULT_ADMIN_EMAIL;

const emptyForm = {
  name: "",
  email: "",
  password: "",
  role: "employee",
  status: "active",
  employee_id: "",
  designation: "",
  department_id: "",
  shift_id: "",
  manager_id: "",
  joining_date: "",
  emergency_contact: "",
};

function Employees() {
  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");
      const [employeeRes, departmentRes, shiftRes] = await Promise.all([
        API.get("/admin/employees"),
        API.get("/departments"),
        API.get("/shifts"),
      ]);
      setEmployees(employeeRes.data || []);
      setDepartments(departmentRes.data || []);
      setShifts(shiftRes.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load employee data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredEmployees = useMemo(() => {
    const query = search.trim().toLowerCase();
    return employees.filter((employee) => employee.email !== DEFAULT_ADMIN_EMAIL).filter((employee) =>
      [employee.name, employee.email, employee.employee_id, employee.designation, employee.department_name]
        .join(" ")
        .toLowerCase()
        .includes(query)
    );
  }, [employees, search]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const editEmployee = (employee) => {
    setMessage("");
    setError("");
    setEditingId(employee.id);
    setForm({
      ...emptyForm,
      name: employee.name || "",
      email: employee.email || "",
      role: employee.role || "employee",
      status: employee.status || "active",
      employee_id: employee.employee_id || "",
      designation: employee.designation || "",
      department_id: employee.department_id ? String(employee.department_id) : "",
      shift_id: employee.shift_id ? String(employee.shift_id) : "",
      manager_id: employee.manager_id ? String(employee.manager_id) : "",
      joining_date: employee.joining_date ? String(employee.joining_date).slice(0, 10) : "",
      emergency_contact: employee.emergency_contact || "",
    });
  };

  const saveEmployee = async (event) => {
    event.preventDefault();
    if (saving) return;

    const payload = {
      ...form,
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      department_id: form.department_id || null,
      shift_id: form.shift_id || null,
      manager_id: form.manager_id || null,
      employee_id: form.employee_id.trim() || null,
      designation: form.designation.trim() || null,
      emergency_contact: form.emergency_contact.trim() || null,
      joining_date: form.joining_date || null,
    };
    if (editingId) delete payload.password;

    try {
      setSaving(true);
      setError("");
      setMessage("");
      if (editingId) {
        await API.put(`/admin/employees/${editingId}`, payload);
        setMessage("Employee updated successfully.");
      } else {
        await API.post("/admin/employees", payload);
        setMessage("Employee created successfully.");
      }
      resetForm();
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save employee.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 p-4 text-white sm:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-3xl font-bold">Employee Management</h1>
            <p className="mt-2 text-slate-400">Create employees and maintain their role, status, and assignments.</p>
          </div>
          <button onClick={loadData} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 px-4 py-3 font-semibold hover:bg-white/20 disabled:opacity-60">
            <RefreshCw size={17} /> Refresh
          </button>
        </div>

        {error && <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-red-300">{error}</p>}
        {message && <p role="status" className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-300">{message}</p>}

        <form onSubmit={saveEmployee} className="mb-8 rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">
          <h2 className="mb-4 text-xl font-semibold">{editingId ? "Edit Employee" : "Add Employee"}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Full name" className="rounded-xl border border-slate-700 bg-slate-900 p-3" />
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email" className="rounded-xl border border-slate-700 bg-slate-900 p-3" />
            {!editingId && <input required type="password" autoComplete="new-password" minLength="8" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Password (upper, lower, number, symbol)" className="rounded-xl border border-slate-700 bg-slate-900 p-3" />}
            <input value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} placeholder="Employee ID" className="rounded-xl border border-slate-700 bg-slate-900 p-3" />
            <input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="Designation" className="rounded-xl border border-slate-700 bg-slate-900 p-3" />
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 p-3">
              <option value="employee">Employee</option><option value="admin">Admin</option>
            </select>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 p-3">
              <option value="active">Active</option><option value="inactive">Inactive</option>
            </select>
            <select value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 p-3">
              <option value="">No department</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.department_name}</option>)}
            </select>
            <select value={form.shift_id} onChange={(e) => setForm({ ...form, shift_id: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 p-3">
              <option value="">No shift</option>{shifts.map((shift) => <option key={shift.id} value={shift.id}>{shift.shift_name}</option>)}
            </select>
            <select value={form.manager_id} onChange={(e) => setForm({ ...form, manager_id: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 p-3">
              <option value="">No manager</option>{employees.filter((employee) => employee.email !== DEFAULT_ADMIN_EMAIL && employee.id !== editingId).map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}
            </select>
            <input type="date" value={form.joining_date} onChange={(e) => setForm({ ...form, joining_date: e.target.value })} className="rounded-xl border border-slate-700 bg-slate-900 p-3" />
            <input value={form.emergency_contact} onChange={(e) => setForm({ ...form, emergency_contact: e.target.value })} placeholder="Emergency contact" className="rounded-xl border border-slate-700 bg-slate-900 p-3" />
          </div>
          <div className="mt-4 flex gap-3">
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 font-semibold hover:bg-blue-500 disabled:opacity-60">
              <UserPlus size={17} /> {saving ? "Saving..." : editingId ? "Update Employee" : "Create Employee"}
            </button>
            {editingId && <button type="button" onClick={resetForm} className="rounded-xl border border-white/10 px-4 py-3 text-slate-300">Cancel</button>}
          </div>
        </form>

        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative w-full sm:max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search employees" className="w-full rounded-xl border border-slate-700 bg-slate-900 py-3 pl-10 pr-4" />
          </div>
          <span className="self-center text-sm text-slate-400">{filteredEmployees.length} user{filteredEmployees.length === 1 ? "" : "s"}</span>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/5">
          <table className="min-w-full text-left">
            <thead className="bg-white/10 text-slate-300"><tr>{["Name", "Employee ID", "Department", "Shift", "Role", "Status", "Actions"].map((heading) => <th key={heading} className="px-4 py-3">{heading}</th>)}</tr></thead>
            <tbody>
              {loading ? <tr><td colSpan="7" className="px-4 py-8 text-center text-slate-400">Loading employees...</td></tr>
                : filteredEmployees.length === 0 ? <tr><td colSpan="7" className="px-4 py-8 text-center text-slate-400">No employees found.</td></tr>
                  : filteredEmployees.map((employee) => (
                    <tr key={employee.id} className="border-t border-white/10 text-slate-300">
                      <td className="px-4 py-3"><div className="font-medium text-white">{employee.name}</div><div className="text-sm text-slate-400">{employee.email}</div></td>
                      <td className="px-4 py-3">{employee.employee_id || "—"}</td>
                      <td className="px-4 py-3">{employee.department_name || "—"}</td>
                      <td className="px-4 py-3">{employee.shift_name || "—"}</td>
                      <td className="px-4 py-3 capitalize">{employee.role}</td>
                      <td className="px-4 py-3 capitalize">{employee.status}</td>
                      <td className="px-4 py-3"><button onClick={() => editEmployee(employee)} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-500"><Pencil size={15} /> Edit</button></td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default Employees;
