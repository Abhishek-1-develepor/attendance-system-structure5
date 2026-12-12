import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  Bell, Building2, CalendarRange, CheckCircle2, Clock3, Eye, Fingerprint, Globe2, KeyRound,
  Loader2, LockKeyhole, MapPin, Moon, Save, ScanFace, Settings2, ShieldCheck,
  Sun, RotateCcw, UserRound, Wifi, XCircle
} from "lucide-react";
import { AuthContext } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import API from "../services/api";

const defaultUserSettings = {
  theme: "dark", timezone: "Asia/Kolkata", email_notifications: 1, push_notifications: 1,
  attendance_reminders: 1, leave_updates: 1, security_alerts: 1, reminder_time: "09:00",
  auto_checkout_enabled: 1, location_tracking_enabled: 1, face_verification_enabled: 1
};
const defaultOrganization = {
  organization_name: "AttendanceHub", address: "", timezone: "Asia/Kolkata",
  working_days: "Mon,Tue,Wed,Thu,Fri", face_recognition_enabled: 1, face_match_threshold: 0.6,
  leave_policy: { annualLeave: 20, sickLeave: 10, carryForward: 5 },
  system_preferences: { enforceFace: true, requireLocation: true, emailReports: true }
};
const defaultRules = {
  office_start_time: "09:00:00", office_end_time: "18:00:00", late_threshold_minutes: 15,
  half_day_threshold_minutes: 240, geofence_radius_meters: 100, gps_accuracy_threshold_meters: 100,
  outside_warning_minutes: 10, outside_alert_minutes: 30, outside_escalation_minutes: 60,
  outside_approval_reasons: "", auto_checkout_enabled: 1, auto_checkout_grace_minutes: 0
};

const bool = (value) => Boolean(Number(value));
const fieldClass = "settings-input";

function SettingRow({ icon: Icon, title, description, children }) {
  return <div className="settings-row"><div className="settings-row-copy"><Icon size={18} /><div><strong>{title}</strong><span>{description}</span></div></div>{children}</div>;
}

function Settings() {
  const { user, updateUser, logout } = useContext(AuthContext);
  const { theme, setTheme } = useTheme();
  const isAdmin = user?.role === "admin";
  const [activeSection, setActiveSection] = useState(isAdmin ? "organization" : "account");
  const [userSettings, setUserSettings] = useState(defaultUserSettings);
  const [organization, setOrganization] = useState(defaultOrganization);
  const [rules, setRules] = useState(defaultRules);
  const [security, setSecurity] = useState({ faceRegistered: false, geolocationPermission: "browser" });
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [password, setPassword] = useState({ currentPassword: "", newPassword: "", confirmPassword: "" });
  const [notice, setNotice] = useState(null);
  const [geoStatus, setGeoStatus] = useState("Checking...");

  const sections = useMemo(() => isAdmin ? [
    ["organization", "Organization", Building2], ["attendance", "Attendance rules", Clock3],
    ["face", "Face recognition", ScanFace], ["leave", "Leave policies", CalendarRange],
    ["system", "System preferences", Settings2]
  ] : [
    ["account", "Account & profile", UserRound], ["password", "Change password", KeyRound],
    ["notifications", "Notifications", Bell], ["security", "Security & sessions", ShieldCheck],
    ["appearance", "Appearance", Moon], ["attendance", "Attendance preferences", Clock3]
  ], [isAdmin]);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const response = await API.get("/settings");
      const savedUserSettings = { ...defaultUserSettings, ...(response.data.settings || {}) };
      setUserSettings(savedUserSettings);
      if (response.data.settings?.theme) setTheme(savedUserSettings.theme);
      const savedOrganization = response.data.organization || {};
      setOrganization({
        ...defaultOrganization,
        ...savedOrganization,
        leave_policy: { ...defaultOrganization.leave_policy, ...(savedOrganization.leave_policy || {}) },
        system_preferences: { ...defaultOrganization.system_preferences, ...(savedOrganization.system_preferences || {}) }
      });
      const savedRules = response.data.attendanceRules || {};
      setRules({ ...defaultRules, ...savedRules, outside_approval_reasons: savedRules.outside_approval_reasons || "" });
      setSecurity(response.data.security || { faceRegistered: false, geolocationPermission: "browser" });
      if (!isAdmin) {
        const sessionResponse = await API.get("/settings/sessions");
        setSessions(sessionResponse.data.sessions || []);
      }
    } catch (error) {
      setNotice({ type: "error", text: error.response?.data?.message || "Unable to load settings." });
    } finally { setLoading(false); }
  }, [isAdmin, setTheme]);

  useEffect(() => { loadSettings(); }, [loadSettings]);
  useEffect(() => {
    if (!navigator.permissions?.query) { setGeoStatus("Browser permission"); return undefined; }
    let mounted = true;
    navigator.permissions.query({ name: "geolocation" }).then((permission) => {
      if (mounted) setGeoStatus(permission.state === "granted" ? "Allowed" : permission.state === "denied" ? "Denied" : "Not requested");
      permission.onchange = () => setGeoStatus(permission.state === "granted" ? "Allowed" : permission.state === "denied" ? "Denied" : "Not requested");
    }).catch(() => setGeoStatus("Browser permission"));
    return () => { mounted = false; };
  }, []);
  const updateUserField = (event) => {
    const { name, type, checked, value } = event.target;
    setUserSettings((current) => ({ ...current, [name]: type === "checkbox" ? (checked ? 1 : 0) : value }));
  };
  const updateOrgField = (event) => {
    const { name, value, type, checked } = event.target;
    setOrganization((current) => ({ ...current, [name]: type === "checkbox" ? (checked ? 1 : 0) : value }));
  };
  const updateRuleField = (event) => setRules((current) => ({ ...current, [event.target.name]: event.target.value }));
  const save = async (event) => {
    event?.preventDefault();
    setSaving(true); setNotice(null);
    try {
      if (isAdmin && ["organization", "face", "leave", "system"].includes(activeSection)) {
        const response = await API.put("/settings/organization", {
          ...organization, working_days: Array.isArray(organization.working_days) ? organization.working_days : organization.working_days.split(",").filter(Boolean),
          leave_policy: organization.leave_policy, system_preferences: organization.system_preferences
        });
        setNotice({ type: "success", text: response.data.message });
      } else if (isAdmin && activeSection === "attendance") {
        const response = await API.put("/settings/attendance-rules", rules);
        setNotice({ type: "success", text: response.data.message });
      } else {
        const response = await API.put("/settings/user", userSettings);
        setNotice({ type: "success", text: response.data.message });
        updateUser({ timezone: userSettings.timezone });
      }
    } catch (error) { setNotice({ type: "error", text: error.response?.data?.message || "Unable to save settings." }); }
    finally { setSaving(false); }
  };
  const changePassword = async (event) => {
    event?.preventDefault();
    if (password.newPassword !== password.confirmPassword) { setNotice({ type: "error", text: "New passwords do not match." }); return; }
    setSaving(true); setNotice(null);
    try {
      const response = await API.post("/settings/password", password);
      setNotice({ type: "success", text: response.data.message });
      setPassword({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setTimeout(logout, 1200);
    } catch (error) { setNotice({ type: "error", text: error.response?.data?.message || "Unable to change password." }); }
    finally { setSaving(false); }
  };
  const reset = () => { loadSettings(); setNotice({ type: "success", text: "Settings reset to the saved values." }); };
  const setPolicy = (name, value) => setOrganization((current) => ({ ...current, leave_policy: { ...current.leave_policy, [name]: value } }));
  const setPreference = (name, value) => setOrganization((current) => ({ ...current, system_preferences: { ...current.system_preferences, [name]: value } }));

  if (loading) return <div className="settings-loading"><Loader2 className="settings-spin" size={24} /> Loading settings...</div>;
  return <div className="settings-page">
    <header className="settings-header"><div><p className="settings-kicker">Workspace configuration</p><h1>{isAdmin ? "Admin Settings" : "Employee Settings"}</h1><p>Manage your AttendanceHub preferences and security controls.</p></div><div className="settings-header-icon"><Settings2 size={26} /></div></header>
    {notice && <div className={`settings-notice ${notice.type === "success" ? "settings-success" : "settings-error"}`} role={notice.type === "error" ? "alert" : "status"}>{notice.type === "success" ? <CheckCircle2 size={18} /> : <XCircle size={18} />}{notice.text}</div>}
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="Settings sections">{sections.map(([id, label, Icon]) => <button key={id} type="button" className={activeSection === id ? "is-active" : ""} onClick={() => { setActiveSection(id); setNotice(null); }}><Icon size={18} /><span>{label}</span></button>)}</nav>
      <form className="settings-card" onSubmit={save}>
        {activeSection === "account" && <><SectionTitle icon={UserRound} title="Account & profile" description="Your identity and locale preferences are shared with the workspace." /><div className="settings-grid"><label>Full name<input className={fieldClass} value={user?.name || ""} readOnly /></label><label>Email address<input className={fieldClass} value={user?.email || ""} readOnly /></label><label>Timezone<select className={fieldClass} name="timezone" value={userSettings.timezone} onChange={updateUserField}><TimezoneOptions /></select></label></div><InfoPanel icon={Globe2} title="Timezone is set to IST" text="Attendance times and reports use Asia/Kolkata unless you choose another supported timezone." /></>}
        {activeSection === "password" && <><SectionTitle icon={KeyRound} title="Change password" description="Use a strong password to protect your account. All active sessions will be signed out." /><div className="settings-grid"><label>Current password<input className={fieldClass} type="password" value={password.currentPassword} onChange={(e) => setPassword({ ...password, currentPassword: e.target.value })} required /></label><label>New password<input className={fieldClass} type="password" value={password.newPassword} onChange={(e) => setPassword({ ...password, newPassword: e.target.value })} minLength="8" required /></label><label>Confirm new password<input className={fieldClass} type="password" value={password.confirmPassword} onChange={(e) => setPassword({ ...password, confirmPassword: e.target.value })} required /></label></div><button className="settings-primary" type="button" onClick={changePassword} disabled={saving}><LockKeyhole size={17} /> Change password</button></>}
        {activeSection === "notifications" && <><SectionTitle icon={Bell} title="Notification preferences" description="Choose which updates should reach you." /><SettingRow icon={Bell} title="Email notifications" description="Receive important account and attendance updates by email."><Toggle name="email_notifications" checked={bool(userSettings.email_notifications)} onChange={updateUserField} /></SettingRow><SettingRow icon={Wifi} title="Push notifications" description="Show real-time alerts in the application."><Toggle name="push_notifications" checked={bool(userSettings.push_notifications)} onChange={updateUserField} /></SettingRow><SettingRow icon={Clock3} title="Attendance reminders" description="Remind you to check in and check out."><Toggle name="attendance_reminders" checked={bool(userSettings.attendance_reminders)} onChange={updateUserField} /></SettingRow><SettingRow icon={CheckCircle2} title="Leave updates" description="Notify you when leave requests change status."><Toggle name="leave_updates" checked={bool(userSettings.leave_updates)} onChange={updateUserField} /></SettingRow><label className="settings-inline-field">Reminder time<input className={fieldClass} type="time" name="reminder_time" value={userSettings.reminder_time?.slice(0, 5)} onChange={updateUserField} /></label></>}
        {activeSection === "security" && <><SectionTitle icon={ShieldCheck} title="Security & active sessions" description="Review account protection and browser permissions." /><StatusRow icon={ScanFace} title="Face recognition registration" value={security.faceRegistered ? "Registered" : "Not registered"} good={security.faceRegistered} /><StatusRow icon={MapPin} title="Geolocation permission" value={geoStatus} good={geoStatus === "Allowed"} /><div className="settings-session-box"><strong>{sessions.length} active session{sessions.length === 1 ? "" : "s"}</strong><span>Sessions are revoked automatically when your password changes.</span><button type="button" className="settings-secondary" onClick={async () => { await API.delete("/settings/sessions"); setSessions([]); setNotice({ type: "success", text: "All other sessions have been signed out." }); }}>Sign out other sessions</button></div></>}
        {activeSection === "appearance" && <><SectionTitle icon={Moon} title="Appearance" description="Choose how AttendanceHub should look across every page and device." /><div className="settings-theme-grid">{[["dark", Moon, "Dark"], ["light", Sun, "Light"], ["system", Settings2, "System"]].map(([value, Icon, label]) => <button type="button" key={value} className={theme === value ? "is-selected" : ""} onClick={() => { setTheme(value); setUserSettings({ ...userSettings, theme: value }); }}><Icon size={20} /><strong>{label}</strong><span>{value === "system" ? "Follow device" : `${label} interface`}</span></button>)}</div></>}
        {activeSection === "attendance" && isAdmin && <><SectionTitle icon={Clock3} title="Office working hours & attendance rules" description="These rules affect attendance calculations for the whole organization." /><div className="settings-grid"><label>Office opens<input className={fieldClass} type="time" name="office_start_time" value={rules.office_start_time?.slice(0, 5)} onChange={updateRuleField} /></label><label>Office closes<input className={fieldClass} type="time" name="office_end_time" value={rules.office_end_time?.slice(0, 5)} onChange={updateRuleField} /></label><NumberField label="Late arrival threshold (minutes)" name="late_threshold_minutes" value={rules.late_threshold_minutes} onChange={updateRuleField} min="0" max="720" /><NumberField label="Half-day threshold (minutes)" name="half_day_threshold_minutes" value={rules.half_day_threshold_minutes} onChange={updateRuleField} min="1" max="1440" /><NumberField label="Geofencing radius (meters)" name="geofence_radius_meters" value={rules.geofence_radius_meters} onChange={updateRuleField} min="1" max="100000" /><NumberField label="GPS accuracy threshold (meters)" name="gps_accuracy_threshold_meters" value={rules.gps_accuracy_threshold_meters} onChange={updateRuleField} min="1" max="10000" /></div><SettingRow icon={Clock3} title="Automatic checkout" description="Close an open attendance after the grace period."><Toggle name="auto_checkout_enabled" checked={bool(rules.auto_checkout_enabled)} onChange={(e) => setRules({ ...rules, auto_checkout_enabled: e.target.checked ? 1 : 0 })} /></SettingRow></>}
        {activeSection === "attendance" && !isAdmin && <><SectionTitle icon={Clock3} title="Attendance preferences" description="Personal controls for attendance reminders and verification." /><SettingRow icon={Clock3} title="Automatic checkout" description="Allow the system to close an open attendance after office hours."><Toggle name="auto_checkout_enabled" checked={bool(userSettings.auto_checkout_enabled)} onChange={updateUserField} /></SettingRow><SettingRow icon={MapPin} title="Location tracking" description="Allow location updates while an attendance session is active."><Toggle name="location_tracking_enabled" checked={bool(userSettings.location_tracking_enabled)} onChange={updateUserField} /></SettingRow><SettingRow icon={ScanFace} title="Face verification" description="Use your registered face for attendance verification."><Toggle name="face_verification_enabled" checked={bool(userSettings.face_verification_enabled)} onChange={updateUserField} /></SettingRow><InfoPanel icon={Fingerprint} title="Face registration status" text={security.faceRegistered ? "Your face is registered and ready for verification." : "Register your face from the Register Face page before using face verification."} /></>}
        {activeSection === "organization" && <><SectionTitle icon={Building2} title="Organization information" description="The organization identity shown in reports and communications." /><div className="settings-grid"><label>Organization name<input className={fieldClass} name="organization_name" value={organization.organization_name} onChange={updateOrgField} maxLength="150" required /></label><label>Timezone<select className={fieldClass} name="timezone" value={organization.timezone} onChange={updateOrgField}><TimezoneOptions /></select></label><label className="settings-span-2">Office address<input className={fieldClass} name="address" value={organization.address || ""} onChange={updateOrgField} maxLength="255" /></label><label className="settings-span-2">Working days<input className={fieldClass} name="working_days" value={Array.isArray(organization.working_days) ? organization.working_days.join(",") : organization.working_days} onChange={updateOrgField} /></label></div></>}
        {activeSection === "face" && <><SectionTitle icon={ScanFace} title="Face recognition configuration" description="Tune recognition behavior without changing employee registration data." /><SettingRow icon={ScanFace} title="Enable face recognition" description="Require face verification for supported attendance flows."><Toggle name="face_recognition_enabled" checked={bool(organization.face_recognition_enabled)} onChange={updateOrgField} /></SettingRow><label>Face match threshold<input className={fieldClass} type="number" step="0.01" min="0.4" max="0.95" value={organization.face_match_threshold} onChange={(e) => setOrganization({ ...organization, face_match_threshold: e.target.value })} /></label><InfoPanel icon={ShieldCheck} title="Recommended range: 0.55 - 0.75" text="Higher values reduce false matches but may require better lighting and camera positioning." /></>}
        {activeSection === "leave" && <><SectionTitle icon={CalendarIcon} title="Leave policies" description="Set annual allowances used by your leave workflow." /><div className="settings-grid"><NumberField label="Annual leave allowance (days)" value={organization.leave_policy.annualLeave} onChange={(e) => setPolicy("annualLeave", e.target.value)} min="0" max="365" /><NumberField label="Sick leave allowance (days)" value={organization.leave_policy.sickLeave} onChange={(e) => setPolicy("sickLeave", e.target.value)} min="0" max="365" /><NumberField label="Carry-forward limit (days)" value={organization.leave_policy.carryForward} onChange={(e) => setPolicy("carryForward", e.target.value)} min="0" max="365" /></div></>}
        {activeSection === "system" && <><SectionTitle icon={Settings2} title="System preferences" description="Organization-wide defaults for secure attendance operation." /><SettingRow icon={ScanFace} title="Enforce face verification" description="Use face verification wherever it is configured for attendance."><Toggle checked={Boolean(organization.system_preferences.enforceFace)} onChange={(e) => setPreference("enforceFace", e.target.checked)} /></SettingRow><SettingRow icon={MapPin} title="Require location permission" description="Ask employees for location while attendance is active."><Toggle checked={Boolean(organization.system_preferences.requireLocation)} onChange={(e) => setPreference("requireLocation", e.target.checked)} /></SettingRow><SettingRow icon={Bell} title="Email reports" description="Allow scheduled report delivery to administrators."><Toggle checked={Boolean(organization.system_preferences.emailReports)} onChange={(e) => setPreference("emailReports", e.target.checked)} /></SettingRow></>}
        {activeSection !== "password" && activeSection !== "security" && <div className="settings-actions"><button type="button" className="settings-secondary" onClick={reset}><RotateCcw size={16} /> Reset</button><button type="submit" className="settings-primary" disabled={saving}>{saving ? <Loader2 className="settings-spin" size={17} /> : <Save size={17} />}{saving ? "Saving..." : "Save changes"}</button></div>}
      </form>
    </div>
  </div>;
}

function SectionTitle({ icon: Icon, title, description }) { return <div className="settings-section-title"><div className="settings-section-icon"><Icon size={20} /></div><div><h2>{title}</h2><p>{description}</p></div></div>; }
function InfoPanel({ icon: Icon, title, text }) { return <div className="settings-info"><Icon size={19} /><div><strong>{title}</strong><span>{text}</span></div></div>; }
function StatusRow({ icon: Icon, title, value, good }) { return <div className="settings-status-row"><Icon size={19} /><strong>{title}</strong><span className={good ? "status-good" : "status-neutral"}>{good ? <CheckCircle2 size={15} /> : <Eye size={15} />}{value}</span></div>; }
function Toggle({ name, checked, onChange }) { return <label className="settings-toggle"><input name={name} type="checkbox" checked={checked} onChange={onChange} /><span /></label>; }
function NumberField({ label, name, value, onChange, min, max }) { return <label>{label}<input className={fieldClass} type="number" name={name} value={value ?? ""} min={min} max={max} onChange={onChange} required /></label>; }
function TimezoneOptions() { return <>{["Asia/Kolkata", "UTC", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York"].map((timezone) => <option key={timezone} value={timezone}>{timezone === "Asia/Kolkata" ? "IST (Asia/Kolkata)" : timezone}</option>)}</>; }
function CalendarIcon(props) { return <Clock3 {...props} />; }

export default Settings;
