import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Circle, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import API from "../services/api";
import socket from "../services/socket";
import { getIndiaDateString } from "../utils/dateTime";

const STALE_SECONDS = 90;
const OFFLINE_SECONDS = 300;

const markerIcon = (status) => L.divIcon({
  className: "tracking-marker-wrapper",
  html: `<span class="tracking-marker tracking-marker-${status.toLowerCase()}"></span>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
  popupAnchor: [0, -10],
});

const hasCoordinates = (item) => Number.isFinite(Number(item?.latitude))
  && Number.isFinite(Number(item?.longitude));

function MapViewport({ selected, points, fitRequest }) {
  const map = useMap();
  useEffect(() => {
    if (selected && hasCoordinates(selected)) {
      map.flyTo([Number(selected.latitude), Number(selected.longitude)], Math.max(map.getZoom(), 15), { duration: 0.5 });
    } else if (fitRequest > 0 && points.length > 0) {
      map.fitBounds(points.map((point) => [Number(point.latitude), Number(point.longitude)]), { padding: [30, 30] });
    }
  }, [map, selected, points, fitRequest]);
  return null;
}

const formatDate = (value) => value ? new Date(value).toLocaleString() : "No recent valid location";
const photoUrl = (photo) => photo && (/^https?:\/\//i.test(photo) ? photo : `${API.defaults.baseURL.replace(/\/api\/?$/, "")}${photo}`);
const formatDuration = (checkIn) => {
  if (!checkIn) return "-";
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(checkIn).getTime()) / 60000));
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
};

function Tracking() {
  const [locations, setLocations] = useState([]);
  const [activities, setActivities] = useState([]);
  const [officeLocation, setOfficeLocation] = useState(null);
  const [geofenceRadius, setGeofenceRadius] = useState(2000);
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [employeeFilter, setEmployeeFilter] = useState("all");
  const [activityFilter, setActivityFilter] = useState("all");
  const [gpsFilter, setGpsFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [historyDate, setHistoryDate] = useState(getIndiaDateString());
  const [history, setHistory] = useState([]);
  const [playbackIndex, setPlaybackIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [fitRequest, setFitRequest] = useState(0);
  const [error, setError] = useState("");
  const [lastRefresh, setLastRefresh] = useState(null);
  const [, setClock] = useState(Date.now());
  const loadRef = useRef(null);

  const loadTracking = useCallback(async () => {
    setError("");
    try {
      const [locationsResponse, activitiesResponse] = await Promise.all([
        API.get("/attendance/live"),
        API.get("/attendance/outside-activities"),
      ]);
      const liveData = locationsResponse.data || {};
      setLocations(Array.isArray(liveData) ? liveData : liveData.locations || []);
      if (!Array.isArray(liveData) && liveData.officeLocation) {
        setOfficeLocation([Number(liveData.officeLocation.latitude), Number(liveData.officeLocation.longitude)]);
        setGeofenceRadius(Number(liveData.geofenceRadiusMeters || 2000));
      }
      setActivities(activitiesResponse.data || []);
      setLastRefresh(new Date());
    } catch (loadError) {
      setError(loadError.response?.data?.message || "Unable to load live tracking data.");
    } finally {
      setLoading(false);
    }
  }, []);

  loadRef.current = loadTracking;
  useEffect(() => { loadTracking(); }, [loadTracking]);

  useEffect(() => {
    const handleLocationUpdate = (payload) => {
      setLocations((current) => {
        const index = current.findIndex((item) => String(item.user_id) === String(payload.userId));
        if (index < 0) {
          loadRef.current?.();
          return current;
        }
        const next = [...current];
        next[index] = {
          ...next[index],
          latitude: payload.latitude,
          longitude: payload.longitude,
          accuracy: payload.accuracy,
          tracked_at: payload.trackedAt,
          tracking_status: "LIVE",
          outside_reason: payload.reason ?? next[index].outside_reason,
          outsideActivity: payload.outsideActivity || next[index].outsideActivity,
        };
        return next;
      });
    };
    const refresh = () => loadRef.current?.();
    socket.on("location-update", handleLocationUpdate);
    socket.on("attendance-update", refresh);
    socket.on("admin-notification", refresh);
    const timer = window.setInterval(() => setClock(Date.now()), 15000);
    return () => {
      socket.off("location-update", handleLocationUpdate);
      socket.off("attendance-update", refresh);
      socket.off("admin-notification", refresh);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!playing || history.length < 2) return undefined;
    const timer = window.setInterval(() => {
      setPlaybackIndex((current) => {
        if (current >= history.length - 1) {
          setPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, 700);
    return () => window.clearInterval(timer);
  }, [playing, history.length]);

  const getTrackingStatus = (item) => {
    if (!item?.tracked_at) return "OFFLINE";
    const ageSeconds = Math.max(0, (Date.now() - new Date(item.tracked_at).getTime()) / 1000);
    if (ageSeconds <= STALE_SECONDS) return "LIVE";
    if (ageSeconds <= OFFLINE_SECONDS) return "STALE";
    return "OFFLINE";
  };
  const getActivityStatus = (item) => {
    const reason = item.outside_reason || item.outsideActivity?.reason || "";
    if (reason === "Lunch / Meal" || reason === "Tea / Short Break") return "On Break";
    if (item.outside_started_at || item.outsideActivity?.id || item.outside_reason) return "Outside Office";
    return "Working";
  };
  const departments = useMemo(() => [...new Map(locations.filter((item) => item.department_id || item.department_name).map((item) => [
    String(item.department_id || item.department_name),
    { id: item.department_id || item.department_name, name: item.department_name || "Unassigned" },
  ])).values()].sort((a, b) => a.name.localeCompare(b.name)), [locations]);
  const employees = useMemo(() => locations.map((item) => ({ id: item.user_id, name: item.name, employeeId: item.employee_id })).sort((a, b) => a.name.localeCompare(b.name)), [locations]);
  const filteredLocations = useMemo(() => {
    const term = search.trim().toLowerCase();
    return locations.filter((item) => {
      const matchesSearch = !term || `${item.name || ""} ${item.employee_id || ""}`.toLowerCase().includes(term);
      return matchesSearch
        && (departmentFilter === "all" || String(item.department_id ?? item.department_name) === String(departmentFilter))
        && (employeeFilter === "all" || String(item.user_id) === String(employeeFilter))
        && (activityFilter === "all" || getActivityStatus(item) === activityFilter)
        && (gpsFilter === "all" || getTrackingStatus(item) === gpsFilter);
    });
  }, [locations, search, departmentFilter, employeeFilter, activityFilter, gpsFilter]);
  const selectedEmployee = selected && filteredLocations.some((item) => item.user_id === selected.user_id)
    ? selected : filteredLocations[0] || null;
  const mapPoints = filteredLocations.filter(hasCoordinates);
  const distanceFromOffice = (item) => officeLocation && hasCoordinates(item)
    ? Math.round(L.latLng(officeLocation).distanceTo([Number(item.latitude), Number(item.longitude)]))
    : null;
  const statusClass = (status) => ({ LIVE: "text-emerald-300", STALE: "text-amber-300", OFFLINE: "text-slate-400" }[status] || "text-slate-300");

  const loadHistory = async () => {
    if (!selectedEmployee) return;
    setHistoryLoading(true);
    try {
      const response = await API.get("/attendance/tracking-history", { params: { userId: selectedEmployee.user_id, date: historyDate } });
      const points = (response.data.points || []).filter(hasCoordinates);
      setHistory(points);
      setPlaybackIndex(0);
      setPlaying(false);
    } catch (historyError) {
      setError(historyError.response?.data?.message || "Unable to load movement history.");
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 p-4 text-white sm:p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div><h1 className="text-3xl font-bold">Live Employee Tracking</h1><p className="mt-1 text-sm text-slate-400">Admin-only locations based on validated GPS reports.</p></div>
          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setFitRequest((value) => value + 1)} className="rounded-lg border border-white/20 px-4 py-2 text-sm text-slate-200 hover:bg-white/10">Fit all</button><button type="button" onClick={loadTracking} className="rounded-lg border border-cyan-400/40 px-4 py-2 text-sm text-cyan-200 hover:bg-cyan-400/10">Refresh{lastRefresh ? ` · ${formatDate(lastRefresh)}` : ""}</button></div>
        </div>
        <div className="mb-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or employee ID" className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white lg:col-span-2" />
          <select value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm"><option value="all">All departments</option>{departments.map((department) => <option key={department.id} value={String(department.id)}>{department.name}</option>)}</select>
          <select value={employeeFilter} onChange={(event) => setEmployeeFilter(event.target.value)} className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm"><option value="all">All employees</option>{employees.map((employee) => <option key={employee.id} value={String(employee.id)}>{employee.name} ({employee.employeeId || employee.id})</option>)}</select>
          <select value={activityFilter} onChange={(event) => setActivityFilter(event.target.value)} className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm"><option value="all">All attendance states</option><option>Working</option><option>On Break</option><option>Outside Office</option></select>
          <select value={gpsFilter} onChange={(event) => setGpsFilter(event.target.value)} className="rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm"><option value="all">All GPS states</option><option>LIVE</option><option>STALE</option><option>OFFLINE</option></select>
        </div>
        {error && <div className="mb-4 rounded-lg border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">{error}</div>}
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{["Working", "On Break", "Outside Office"].map((status) => <div key={status} className="rounded-xl border border-white/10 bg-white/5 p-4"><p className="text-sm text-slate-400">{status}</p><p className="mt-1 text-2xl font-bold">{locations.filter((item) => getActivityStatus(item) === status).length}</p></div>)}<div className="rounded-xl border border-white/10 bg-white/5 p-4"><p className="text-sm text-slate-400">GPS Offline</p><p className="mt-1 text-2xl font-bold">{locations.filter((item) => getTrackingStatus(item) === "OFFLINE").length}</p></div></div>
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
          {officeLocation ? <MapContainer center={officeLocation} zoom={14} scrollWheelZoom className="h-[430px] w-full sm:h-[560px]"><TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" /><Marker position={officeLocation}><Popup>Office · Geofence {geofenceRadius}m</Popup></Marker><Circle center={officeLocation} radius={geofenceRadius} pathOptions={{ color: "#22d3ee", fillColor: "#22d3ee", fillOpacity: 0.08 }} /><MapViewport selected={selectedEmployee} points={mapPoints} fitRequest={fitRequest} />{mapPoints.map((item) => { const gpsStatus = getTrackingStatus(item); const activityStatus = getActivityStatus(item); return <Marker key={item.user_id} position={[Number(item.latitude), Number(item.longitude)]} icon={markerIcon(gpsStatus)} eventHandlers={{ click: () => setSelected(item) }}><Popup><div className="min-w-56 text-sm">{item.profile_photo && <img src={photoUrl(item.profile_photo)} alt="" className="mb-2 h-12 w-12 rounded-full object-cover" />}<strong>{item.name}</strong><p>Employee ID: {item.employee_id || "-"}</p><p>Department: {item.department_name || "-"}</p><p>Attendance: {item.attendance_status || "-"}</p><p>Activity: {activityStatus}</p><p>Distance: {distanceFromOffice(item) ?? "-"}m</p><p>GPS accuracy: {item.accuracy ?? "-"}m</p><p className={statusClass(gpsStatus)}>GPS: {gpsStatus}</p><p>Last update: {formatDate(item.tracked_at)}</p><p>Check-in duration: {formatDuration(item.check_in)}</p></div></Popup></Marker>; })}</MapContainer> : <div className="flex h-[430px] items-center justify-center text-slate-400">{loading ? "Loading office map configuration..." : "Office map configuration is unavailable."}</div>}
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-2">{filteredLocations.map((item) => <button type="button" key={item.user_id} onClick={() => setSelected(item)} className="rounded-xl border border-white/10 bg-white/5 p-4 text-left hover:bg-white/10"><div className="flex justify-between gap-2"><span className="font-semibold">{item.name} · {item.department_name || "No department"}</span><span className={`text-sm font-semibold ${statusClass(getTrackingStatus(item))}`}>{getTrackingStatus(item)}</span></div><p className="mt-1 text-sm text-slate-300">{getActivityStatus(item)} · {distanceFromOffice(item) ?? "-"}m from office · Accuracy {item.accuracy ?? "-"}m</p><p className="text-sm text-slate-400">Last update: {formatDate(item.tracked_at)}</p></button>)}{!loading && filteredLocations.length === 0 && <p className="text-slate-400">No employees match the current filters.</p>}</div>
        <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-4"><div className="flex flex-wrap items-end gap-3"><div><label className="block text-sm text-slate-400">Movement history</label><input type="date" value={historyDate} onChange={(event) => setHistoryDate(event.target.value)} className="mt-1 rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm" /></div><button type="button" onClick={loadHistory} disabled={!selectedEmployee || historyLoading} className="rounded-lg bg-cyan-500 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50">{historyLoading ? "Loading..." : `Load ${selectedEmployee?.name || "employee"}`}</button></div>{history.length > 1 && <><div className="mt-4 flex flex-wrap items-center gap-2"><button type="button" onClick={() => setPlaying(true)} disabled={playing || playbackIndex >= history.length - 1} className="rounded bg-emerald-500 px-3 py-1 text-sm font-semibold text-slate-950 disabled:opacity-50">Play</button><button type="button" onClick={() => setPlaying(false)} disabled={!playing} className="rounded bg-amber-400 px-3 py-1 text-sm font-semibold text-slate-950 disabled:opacity-50">Pause</button><button type="button" onClick={() => { setPlaying(false); setPlaybackIndex(0); }} className="rounded bg-slate-700 px-3 py-1 text-sm">Stop</button><input aria-label="Route playback timeline" type="range" min="0" max={history.length - 1} value={playbackIndex} onChange={(event) => { setPlaying(false); setPlaybackIndex(Number(event.target.value)); }} className="min-w-48 flex-1" /><span className="text-xs text-slate-400">{formatDate(history[playbackIndex]?.tracked_at)}</span></div><MapContainer center={[Number(history[0].latitude), Number(history[0].longitude)]} zoom={14} className="mt-4 h-72 w-full"><TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" /><Polyline positions={history.map((point) => [Number(point.latitude), Number(point.longitude)])} pathOptions={{ color: "#475569", weight: 3 }} /><Polyline positions={history.slice(0, playbackIndex + 1).map((point) => [Number(point.latitude), Number(point.longitude)])} pathOptions={{ color: "#f59e0b", weight: 5 }} /><Marker position={[Number(history[playbackIndex].latitude), Number(history[playbackIndex].longitude)]}><Popup>{selectedEmployee?.name} · {formatDate(history[playbackIndex].tracked_at)} · Accuracy {history[playbackIndex].accuracy ?? "-"}m</Popup></Marker><Marker position={[Number(history[0].latitude), Number(history[0].longitude)]}><Popup>Start · {formatDate(history[0].tracked_at)}</Popup></Marker><Marker position={[Number(history.at(-1).latitude), Number(history.at(-1).longitude)]}><Popup>End · {formatDate(history.at(-1).tracked_at)}</Popup></Marker></MapContainer></>}{history.length === 1 && <p className="mt-3 text-sm text-slate-400">One valid GPS point recorded for this date.</p>}{history.length === 0 && <p className="mt-3 text-sm text-slate-400">No recorded GPS points for this employee and date.</p>}</div>
        <div className="mt-8 space-y-3"><h2 className="text-2xl font-semibold">Outside Office Activity</h2>{activities.map((activity) => <div key={activity.id} className="rounded-xl border border-amber-300/20 bg-amber-500/10 p-4"><div className="flex flex-wrap justify-between gap-2"><span className="font-semibold">{activity.name || "Employee"} · {activity.department_name || "No department"}</span><span className="text-sm text-slate-300">{activity.status} / Approval: {activity.approval_status}</span></div><p className="mt-1 text-sm text-slate-300">Reason: {activity.reason || "Awaiting employee reason"} · Started: {formatDate(activity.started_at)} · Returned: {activity.returned_at ? formatDate(activity.returned_at) : "Outside now"}</p></div>)}</div>
      </div>
    </div>
  );
}

export default Tracking;
