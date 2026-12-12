import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import API from "../services/api";
import { Search, ShieldCheck, UserCog, Loader2, KeyRound, ToggleLeft, ToggleRight, RefreshCw } from "lucide-react";

const DEFAULT_ADMIN_EMAIL = import.meta.env.VITE_DEFAULT_ADMIN_EMAIL;

function UserManagement() {
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [resetPasswordId, setResetPasswordId] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const filteredUsers = useMemo(() => {
    const query = search.toLowerCase();
    return users.filter((user) => [user.name, user.email, user.role, user.status].join(" ").toLowerCase().includes(query));
  }, [users, search]);

  const loadUsers = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await API.get("/admin/users");
      setUsers(res.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load users");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const confirmAction = (messageText) => window.confirm(messageText);

  const handleRoleChange = async (user) => {
    if (user.email === DEFAULT_ADMIN_EMAIL) {
      setError("The default super admin role cannot be changed.");
      return;
    }
    if (!confirmAction(`Change ${user.name}'s role to ${user.role === "admin" ? "employee" : "admin"}?`)) return;

    try {
      setBusyId(user.id);
      await API.put(`/admin/users/${user.id}/role`, { role: user.role === "admin" ? "employee" : "admin" });
      setMessage("User role updated successfully.");
      await loadUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update role");
    } finally {
      setBusyId(null);
    }
  };

  const handleStatusChange = async (user) => {
    if (user.email === DEFAULT_ADMIN_EMAIL) {
      setError("The default super admin account cannot be deactivated.");
      return;
    }
    if (!confirmAction(`Change ${user.name}'s status to ${user.status === "active" ? "inactive" : "active"}?`)) return;

    try {
      setBusyId(user.id);
      await API.put(`/admin/users/${user.id}/status`, { status: user.status === "active" ? "inactive" : "active" });
      setMessage("User status updated successfully.");
      await loadUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to update status");
    } finally {
      setBusyId(null);
    }
  };

  const handlePasswordReset = async (user) => {
    if (!newPassword.trim()) {
      setError("Please enter a new password.");
      return;
    }

    if (!confirmAction(`Reset ${user.name}'s password?`)) return;
    if (user.email === DEFAULT_ADMIN_EMAIL) {
      setError("The default super admin password cannot be reset here.");
      return;
    }

    try {
      setBusyId(user.id);
      await API.post(`/admin/users/${user.id}/reset-password`, { password: newPassword });
      setMessage("Password reset successfully.");
      setNewPassword("");
      setResetPasswordId(null);
      await loadUsers();
    } catch (err) {
      setError(err.response?.data?.message || "Unable to reset password");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-slate-950 via-slate-900 to-black p-4 sm:p-6">
      <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} className="mx-auto w-full max-w-7xl">
        <div className="mb-8 flex flex-col gap-4 rounded-3xl border border-white/10 bg-white/5 p-6 shadow-2xl backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-white">User Management</h1>
            <p className="mt-2 text-slate-400">Manage user roles, activation status, and password resets securely.</p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-300">
            <ShieldCheck size={16} />
            Admin-only access
          </div>
        </div>

        {message && <div className="mb-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-emerald-400">{message}</div>}
        {error && <div className="mb-4 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-red-400">{error}</div>}

        <div className="mb-6 flex flex-col gap-3 rounded-3xl border border-white/10 bg-white/5 p-4 shadow-xl backdrop-blur-xl md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, email, role, or status" className="w-full rounded-xl border border-slate-700 bg-slate-900/70 py-3 pl-10 pr-4 text-white outline-none focus:border-blue-500" />
          </div>
          <button onClick={loadUsers} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-500">
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        <div className="overflow-x-auto rounded-3xl border border-white/10 bg-white/5 shadow-2xl backdrop-blur-xl">
          <table className="min-w-full">
            <thead className="bg-white/10 text-left text-slate-200">
              <tr>
                <th className="px-4 py-4">Name</th>
                <th className="px-4 py-4">Email</th>
                <th className="px-4 py-4">Role</th>
                <th className="px-4 py-4">Status</th>
                <th className="px-4 py-4">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="mx-auto mb-2 animate-spin" size={20} />
                    Loading users...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-4 py-10 text-center text-slate-400">No users found.</td>
                </tr>
              ) : (
                filteredUsers.map((user) => (
                  <tr key={user.id} className="border-t border-white/10 text-slate-300">
                    <td className="px-4 py-4 font-semibold text-white">{user.name}</td>
                    <td className="px-4 py-4">{user.email}</td>
                    <td className="px-4 py-4 capitalize">{user.role || "employee"}</td>
                    <td className="px-4 py-4 capitalize">{user.status || "active"}</td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => handleRoleChange(user)} disabled={busyId === user.id} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60">
                          <UserCog size={15} />
                          {user.role === "admin" ? "Demote" : "Promote"}
                        </button>
                        <button onClick={() => handleStatusChange(user)} disabled={busyId === user.id} className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-500 disabled:opacity-60">
                          {user.status === "active" ? <ToggleLeft size={15} /> : <ToggleRight size={15} />}
                          {user.status === "active" ? "Deactivate" : "Activate"}
                        </button>
                        <button onClick={() => setResetPasswordId(resetPasswordId === user.id ? null : user.id)} disabled={user.email === DEFAULT_ADMIN_EMAIL} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50">
                          <KeyRound size={15} />
                          Reset Password
                        </button>
                      </div>
                      {resetPasswordId === user.id && (
                        <div className="mt-3 flex flex-col gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-3 md:flex-row">
                          <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password" className="flex-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-white outline-none" />
                          <button onClick={() => handlePasswordReset(user)} disabled={busyId === user.id} className="rounded-lg bg-cyan-600 px-3 py-2 text-sm font-semibold text-white hover:bg-cyan-500 disabled:opacity-60">
                            Save
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
}

export default UserManagement;