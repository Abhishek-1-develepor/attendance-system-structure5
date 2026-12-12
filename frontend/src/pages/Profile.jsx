import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { AuthContext } from "../context/AuthContext";
import API from "../services/api";
import { Camera, Loader2, Save, UserRound } from "lucide-react";

const emptyProfile = { name: "", email: "", phone: "", address: "", department_name: "", designation: "", employee_id: "", joining_date: "", manager_name: "", emergency_contact: "", profile_photo: "" };

const getPhotoUrl = (photo) => {
  if (!photo) return "";
  if (photo.startsWith("data:image/")) return photo;
  return /^https?:\/\//i.test(photo) ? photo : `${API.defaults.baseURL.replace(/\/api\/?$/, "")}${photo}`;
};

function Profile() {
  const { updateUser } = useContext(AuthContext);
  const [profile, setProfile] = useState(emptyProfile);
  const [preview, setPreview] = useState("");
  const [selectedPhoto, setSelectedPhoto] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [message, setMessage] = useState(null);
  const fileInput = useRef(null);

  const applyProfile = useCallback((user) => {
    setProfile({ ...emptyProfile, ...user });
    setPreview(getPhotoUrl(user.profile_photo));
    updateUser({
      id: user.id,
      name: user.name,
      email: user.email,
      profile_photo: user.profile_photo,
    });
  }, [updateUser]);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setMessage(null);
    try {
      const response = await API.get("/auth/profile");
      applyProfile(response.data.user);
    } catch (error) {
      setMessage({ type: "error", text: error.response?.data?.message || "Unable to load your profile." });
    } finally {
      setLoading(false);
    }
  }, [applyProfile]);

  useEffect(() => { loadProfile(); }, [loadProfile]);

  const updateField = (event) => setProfile((current) => ({ ...current, [event.target.name]: event.target.value }));

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const { name, email, phone, address } = profile;
      const response = await API.put("/auth/profile", { name, email, phone, address });
      applyProfile(response.data.user);
      setMessage({ type: "success", text: response.data.message || "Profile updated successfully." });
    } catch (error) {
      setMessage({ type: "error", text: error.response?.data?.message || "Unable to save profile changes." });
    } finally {
      setSaving(false);
    }
  };

  const selectPhoto = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      setMessage({ type: "error", text: "Choose a PNG, JPEG, or WebP image up to 2 MB." });
      event.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setMessage({ type: "error", text: "Unable to preview the selected photo." });
        return;
      }
      setSelectedPhoto(reader.result);
      setPreview(reader.result);
      setMessage(null);
    };
    reader.onerror = () => setMessage({ type: "error", text: "Unable to read the selected photo." });
    reader.readAsDataURL(file);
  };

  const uploadPhoto = async () => {
    if (!selectedPhoto) return;
    setUploadingPhoto(true);
    setMessage(null);
    try {
      const response = await API.put("/auth/profile/photo", { imageData: selectedPhoto });
      applyProfile(response.data.user);
      setSelectedPhoto("");
      if (fileInput.current) fileInput.current.value = "";
      setMessage({ type: "success", text: response.data.message || "Profile photo updated successfully." });
    } catch (error) {
      setMessage({ type: "error", text: error.response?.data?.message || "Unable to upload your profile photo." });
    } finally {
      setUploadingPhoto(false);
    }
  };

  if (loading) return <div className="flex min-h-96 items-center justify-center gap-3 text-slate-300"><Loader2 className="animate-spin" size={22} />Loading profile…</div>;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-black p-4 text-white sm:p-6">
      <div className="mx-auto w-full max-w-5xl">
        <header className="mb-7 flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-cyan-600 shadow-xl"><UserRound size={27} /></div>
          <div><h1 className="text-3xl font-bold">My Profile</h1><p className="mt-1 text-slate-400">View and update your personal information.</p></div>
        </header>

        {message && <div role={message.type === "error" ? "alert" : "status"} className={`mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${message.type === "success" ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200" : "border-rose-400/25 bg-rose-500/10 text-rose-200"}`}>
          <span>{message.text}</span>
          {message.type === "error" && <button type="button" onClick={loadProfile} className="rounded-lg bg-rose-500/15 px-3 py-2 text-sm font-semibold">Retry</button>}
        </div>}

        <section className="mb-6 rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/10 bg-slate-800 text-slate-400">
              {preview ? <img src={preview} alt={`${profile.name}'s profile`} className="h-full w-full object-cover" /> : <UserRound size={38} />}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="mr-2"><h2 className="font-semibold text-white">Profile photo</h2><p className="mt-1 text-sm text-slate-400">PNG, JPEG, or WebP up to 2 MB.</p></div>
              <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={selectPhoto} className="sr-only" />
              <button type="button" onClick={() => fileInput.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/10 px-4 py-2.5 text-sm font-semibold hover:bg-white/15"><Camera size={17} />Choose photo</button>
              {selectedPhoto && <button type="button" disabled={uploadingPhoto} onClick={uploadPhoto} className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2.5 text-sm font-semibold hover:bg-cyan-500 disabled:opacity-50">{uploadingPhoto ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}{uploadingPhoto ? "Uploading…" : "Save photo"}</button>}
            </div>
          </div>
        </section>

        <form onSubmit={saveProfile} className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-7">
          <h2 className="mb-5 text-lg font-semibold">Personal information</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm text-slate-400">Full name
              <input name="name" value={profile.name || ""} onChange={updateField} required maxLength={100} className="mt-1.5 w-full rounded-lg border border-white/10 bg-slate-950/70 p-3 text-white outline-none focus:border-cyan-500" />
            </label>
            <label className="text-sm text-slate-400">Email
              <input name="email" type="email" value={profile.email || ""} onChange={updateField} required maxLength={100} className="mt-1.5 w-full rounded-lg border border-white/10 bg-slate-950/70 p-3 text-white outline-none focus:border-cyan-500" />
            </label>
            <label className="text-sm text-slate-400">Phone
              <input name="phone" type="tel" value={profile.phone || ""} onChange={updateField} maxLength={50} className="mt-1.5 w-full rounded-lg border border-white/10 bg-slate-950/70 p-3 text-white outline-none focus:border-cyan-500" />
            </label>
            <label className="text-sm text-slate-400">Department
              <input value={profile.department_name || "Not assigned"} readOnly className="mt-1.5 w-full rounded-lg border border-white/10 bg-slate-900/70 p-3 text-slate-300" />
            </label>
            <label className="text-sm text-slate-400">Designation
              <input value={profile.designation || "Not specified"} readOnly className="mt-1.5 w-full rounded-lg border border-white/10 bg-slate-900/70 p-3 text-slate-300" />
            </label>
            <label className="text-sm text-slate-400">Employee ID
              <input value={profile.employee_id || "Not assigned"} readOnly className="mt-1.5 w-full rounded-lg border border-white/10 bg-slate-900/70 p-3 text-slate-300" />
            </label>
            <label className="text-sm text-slate-400">Date of joining
              <input value={profile.joining_date || "Not specified"} readOnly className="mt-1.5 w-full rounded-lg border border-white/10 bg-slate-900/70 p-3 text-slate-300" />
            </label>
            <label className="text-sm text-slate-400">Manager
              <input value={profile.manager_name || "Not assigned"} readOnly className="mt-1.5 w-full rounded-lg border border-white/10 bg-slate-900/70 p-3 text-slate-300" />
            </label>
            <label className="text-sm text-slate-400">Emergency contact
              <input value={profile.emergency_contact || "Not specified"} readOnly className="mt-1.5 w-full rounded-lg border border-white/10 bg-slate-900/70 p-3 text-slate-300" />
            </label>
            <label className="text-sm text-slate-400 sm:col-span-2">Address
              <textarea name="address" value={profile.address || ""} onChange={updateField} maxLength={2000} rows={3} className="mt-1.5 w-full resize-y rounded-lg border border-white/10 bg-slate-950/70 p-3 text-white outline-none focus:border-cyan-500" />
            </label>
          </div>
          <div className="mt-6 flex justify-end">
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-5 py-2.5 font-semibold hover:bg-cyan-500 disabled:opacity-50">{saving ? <Loader2 className="animate-spin" size={17} /> : <Save size={17} />}{saving ? "Saving…" : "Save changes"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default Profile;
