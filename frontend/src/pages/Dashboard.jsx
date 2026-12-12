import { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import API from "../services/api";
import { motion } from "framer-motion";
import { addDaysToIndiaDate, formatAttendanceDateTime, getIndiaDateString } from "../utils/dateTime";
import {
  User,
  CalendarCheck,
  Clock3,
  ScanFace,
  FileClock,
  BarChart3,
  ShieldCheck,
  Users,
  Building2,
  CalendarRange,
  MapPinned,
  Sparkles,
  Clock,
  ArrowUpRight,
} from "lucide-react";

function LiveClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const time = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(now);
  const weekday = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
  }).format(now);
  const date = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(now);

  return (
    <div className="live-clock" aria-label={`Current time ${time}, ${weekday}, ${date}`}>
      <div className="live-clock-icon"><Clock size={18} /></div>
      <div>
        <strong>{time}</strong>
        <span>{weekday}</span>
        <span>{date}</span>
        <small>India Standard Time (IST)</small>
      </div>
    </div>
  );
}

function Dashboard() {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);
  const [holidays, setHolidays] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);

  useEffect(() => {
    const loadHolidays = async () => {
      try {
        const res = await API.get("/holidays");
        setHolidays(res.data || []);
      } catch (error) {
        console.error("Failed to load holidays", error);
      }
    };

    const loadAttendance = async () => {
      try {
        const res = await API.get("/attendance/my");
        setAttendanceRecords(Array.isArray(res.data) ? res.data : []);
      } catch (error) {
        console.error("Failed to load attendance summary", error);
      }
    };

    loadHolidays();
    loadAttendance();
  }, []);

  const todayLabel = new Intl.DateTimeFormat(undefined, {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(new Date());

  const formatHolidayDate = (value) => {
    if (!value) return "";

    const parsed = new Date(`${value}T00:00:00`);
    return parsed.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "Asia/Kolkata",
    });
  };

  const today = getIndiaDateString();
  const tomorrowString = addDaysToIndiaDate(new Date(), 1);

  const activeHolidays = (holidays || []).filter((holiday) => holiday.is_active !== 0);
  const todayHoliday = activeHolidays.find((holiday) => holiday.holiday_date === today);
  const tomorrowHoliday = activeHolidays.find((holiday) => holiday.holiday_date === tomorrowString);
  const upcomingHolidays = activeHolidays
    .filter((holiday) => holiday.holiday_date > today)
    .sort((a, b) => a.holiday_date.localeCompare(b.holiday_date))
    .slice(0, 5);

  const currentIndiaDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
  }).format(new Date());
  const todayAttendance = attendanceRecords.find((record) => String(record.attendance_date).slice(0, 10) === currentIndiaDate);
  const attendanceSummary = attendanceRecords.length > 0 ? {
    present: attendanceRecords.filter((record) => record.status === "Present").length,
    absent: attendanceRecords.filter((record) => record.status === "Absent").length,
    leave: attendanceRecords.filter((record) => record.status === "Leave").length,
    percentage: Math.round((attendanceRecords.filter((record) => record.status === "Present").length / attendanceRecords.length) * 100),
  } : null;
  const todayStatus = todayAttendance
    ? todayAttendance.check_out ? "Checked Out" : todayAttendance.check_in ? "Working" : "Not Checked In"
    : "Not Checked In";

  const cardVariants = {
    hidden: {
      opacity: 0,
      y: 20,
    },
    visible: (i) => ({
      opacity: 1,
      y: 0,
      transition: {
        delay: i * 0.06,
        duration: 0.35,
      },
    }),
  };

  return (
    <div className="dashboard-page">
      <div className="dashboard-breadcrumb">Workspace <span>/</span> Dashboard</div>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: .35, ease: "easeOut" }}
        className="dashboard-content"
      >

        {/* Header */}

      
        <div className="dashboard-welcome relative z-50 overflow-visible rounded-3xl border border-white/10 bg-white/5 p-6 shadow-2xl backdrop-blur-xl sm:p-8">

          <div className="flex flex-col items-start gap-6 md:flex-row md:items-center md:justify-between">

            <div className="flex items-center gap-5">

              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-r from-blue-500 to-cyan-500 shadow-xl sm:h-20 sm:w-20">
                <User className="text-white w-10 h-10" />
              </div>

              <div>

                <h1 className="text-2xl font-bold text-white sm:text-3xl lg:text-4xl">
                  Welcome, {user?.name || "User"}
                </h1>

                <p className="text-slate-400 mt-2">
                  Attendance Management Dashboard
                </p>

                <p className="dashboard-date">{todayLabel}</p>

                <span className="inline-block mt-4 rounded-full bg-blue-600/20 border border-blue-500/30 px-4 py-1 text-blue-300 text-sm capitalize">
                  {user?.role}
                </span>

              </div>

            </div>

            <div className="dashboard-welcome-side">
              <LiveClock />
              {todayAttendance && (
                <div className="today-status">
                  <span>Today's Status</span>
                  <strong>{todayStatus}</strong>
                  <small>
                    {todayAttendance.check_in ? `In ${formatAttendanceDateTime(todayAttendance.check_in)}` : "Check-in pending"}
                    {todayAttendance.check_out ? ` · Out ${formatAttendanceDateTime(todayAttendance.check_out)}` : ""}
                    {todayAttendance.working_hours !== null && todayAttendance.working_hours !== undefined ? ` · ${todayAttendance.working_hours}h worked` : ""}
                  </small>
                </div>
              )}
            </div>

          </div>

        </div>

        <div className="mt-8 space-y-4">
          {todayHoliday && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl border border-amber-400/30 bg-amber-500/10 p-4 text-amber-100 shadow-lg backdrop-blur-xl"
            >
              <div className="flex items-center gap-2 font-semibold">
                <CalendarRange size={18} />
                Today is a holiday: {todayHoliday.title}
              </div>
              <p className="mt-2 text-sm text-amber-50/90">
                {todayHoliday.description || "Enjoy your day off."}
              </p>
            </motion.div>
          )}

          {!todayHoliday && tomorrowHoliday && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-3xl border border-cyan-400/30 bg-cyan-500/10 p-4 text-cyan-100 shadow-lg backdrop-blur-xl"
            >
              <div className="flex items-center gap-2 font-semibold">
                <CalendarRange size={18} />
                Reminder: Tomorrow is {tomorrowHoliday.title}
              </div>
              <p className="mt-2 text-sm text-cyan-50/90">
                {tomorrowHoliday.description || "Plan ahead for the holiday."}
              </p>
            </motion.div>
          )}

          
          <motion.div
  initial={{ opacity: 0, y: 20 }}
  animate={{ opacity: 1, y: 0 }}
  className="dashboard-holidays rounded-3xl border border-white/10 bg-white/5 p-4 shadow-xl backdrop-blur-xl"
>
  <h2 className="text-lg font-semibold text-white">
    Upcoming Holidays
  </h2>

  <div className="mt-3 space-y-3">
    {upcomingHolidays.length > 0 ? (
      upcomingHolidays.map((holiday) => (
        <div
          key={holiday.id}
          className="dashboard-holiday-row flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/40 px-4 py-3"
        >
          {/* Left Side */}
          <div className="flex flex-col">
            <span className="holiday-row-heading">
              <CalendarRange size={15} />
              <span>
            <span className="text-base font-semibold text-white">
              {holiday.title}
            </span>

            <span className="text-xs text-slate-400">
              {new Date(holiday.holiday_date).toLocaleDateString("en-IN", {
                weekday: "long",
              })}
            </span>
              </span>
            </span>
          </div>

          {/* Right Side */}
          <div className="text-right">
            <span className="block text-sm font-semibold text-cyan-400">
              {new Date(holiday.holiday_date).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </span>
          </div>
        </div>
      ))
    ) : (
      <p className="text-sm text-slate-400">
        No upcoming holidays scheduled.
      </p>
    )}
  </div>
</motion.div>
        </div>

        {attendanceSummary && (
          <div className="attendance-summary" aria-label="Attendance summary">
            <div><span>Present</span><strong>{attendanceSummary.present}</strong></div>
            <div><span>Absent</span><strong>{attendanceSummary.absent}</strong></div>
            <div><span>Leave</span><strong>{attendanceSummary.leave}</strong></div>
            <div><span>Attendance %</span><strong>{attendanceSummary.percentage}%</strong></div>
          </div>
        )}

        {/* Dashboard Cards */}

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6 lg:mt-10">

          <motion.div
            custom={0}
            variants={cardVariants}
            initial="hidden"
            animate="visible"
            whileHover={{ y: -3, scale: 1.01 }}
            onClick={() => navigate("/attendance")}
            className="dashboard-card cursor-pointer rounded-3xl bg-gradient-to-br from-blue-600 to-cyan-600 p-6 text-white shadow-xl"
          >
            <ArrowUpRight className="dashboard-card-arrow" size={20} />
            <CalendarCheck size={45} />
            <h2 className="text-2xl font-bold mt-5">
              Mark Attendance
            </h2>
            <p className="text-blue-100 mt-2">
              Check In and Check Out using Face Recognition.
            </p>
          </motion.div>

          <motion.div
            custom={1}
            variants={cardVariants}
            initial="hidden"
            animate="visible"
            whileHover={{ y: -3, scale: 1.01 }}
            onClick={() => navigate("/my-attendance")}
            className="dashboard-card cursor-pointer rounded-3xl bg-gradient-to-br from-emerald-600 to-green-500 p-6 text-white shadow-xl"
          >
            <ArrowUpRight className="dashboard-card-arrow" size={20} />
            <Clock3 size={45} />
            <h2 className="text-2xl font-bold mt-5">
              My Attendance
            </h2>
            <p className="text-green-100 mt-2">
              View attendance history and working hours.
            </p>
          </motion.div>

          <motion.div
            custom={2}
            variants={cardVariants}
            initial="hidden"
            animate="visible"
            whileHover={{ y: -3, scale: 1.01 }}
            onClick={() => navigate("/register-face")}
            className="dashboard-card cursor-pointer rounded-3xl bg-gradient-to-br from-purple-600 to-fuchsia-600 p-6 text-white shadow-xl"
          >
            <ArrowUpRight className="dashboard-card-arrow" size={20} />
            <ScanFace size={45} />
            <h2 className="text-2xl font-bold mt-5">
              Register Face
            </h2>
            <p className="text-purple-100 mt-2">
              Register or update your face profile.
            </p>
          </motion.div>

          <motion.div
            custom={3}
            variants={cardVariants}
            initial="hidden"
            animate="visible"
            whileHover={{ y: -3, scale: 1.01 }}
            onClick={() => navigate("/leaves")}
            className="dashboard-card cursor-pointer rounded-3xl bg-gradient-to-br from-orange-500 to-amber-500 p-6 text-white shadow-xl"
          >
            <ArrowUpRight className="dashboard-card-arrow" size={20} />
            <FileClock size={45} />
            <h2 className="text-2xl font-bold mt-5">
              Leave Requests
            </h2>
            <p className="text-orange-100 mt-2">
              Apply and manage leave requests.
            </p>
          </motion.div>

          <motion.div
            custom={4}
            variants={cardVariants}
            initial="hidden"
            animate="visible"
            whileHover={{ y: -3, scale: 1.01 }}
            onClick={() => navigate("/reports")}
            className="dashboard-card cursor-pointer rounded-3xl bg-gradient-to-br from-pink-600 to-rose-600 p-6 text-white shadow-xl"
          >
            <ArrowUpRight className="dashboard-card-arrow" size={20} />
            <BarChart3 size={45} />
            <h2 className="text-2xl font-bold mt-5">
              Reports
            </h2>
            <p className="text-pink-100 mt-2">
              Analyze attendance and performance reports.
            </p>
          </motion.div>

          {user?.role === "admin" && (
            <>
              <motion.div
                custom={5}
                variants={cardVariants}
                initial="hidden"
                animate="visible"
                whileHover={{ y: -3, scale: 1.01 }}
                onClick={() => navigate("/admin")}
                className="cursor-pointer rounded-3xl bg-gradient-to-br from-indigo-600 to-blue-700 p-6 text-white shadow-xl"
              >
                <ShieldCheck size={45} />
                <h2 className="text-2xl font-bold mt-5">
                  Admin Dashboard
                </h2>
                <p className="text-indigo-100 mt-2">
                  Manage the complete attendance system.
                </p>
              </motion.div>

              <motion.div
                custom={6}
                variants={cardVariants}
                initial="hidden"
                animate="visible"
                whileHover={{ y: -3, scale: 1.01 }}
                onClick={() => navigate("/employees")}
                className="cursor-pointer rounded-3xl bg-gradient-to-br from-teal-600 to-cyan-600 p-6 text-white shadow-xl"
              >
                <Users size={45} />
                <h2 className="text-2xl font-bold mt-5">
                  Employees
                </h2>
                <p className="text-cyan-100 mt-2">
                  Manage employee records and details.
                </p>
              </motion.div>

              <motion.div
                custom={7}
                variants={cardVariants}
                initial="hidden"
                animate="visible"
                whileHover={{ y: -3, scale: 1.01 }}
                onClick={() => navigate("/departments")}
                className="cursor-pointer rounded-3xl bg-gradient-to-br from-violet-600 to-purple-700 p-6 text-white shadow-xl"
              >
                <Building2 size={45} />
                <h2 className="text-2xl font-bold mt-5">
                  Departments
                </h2>
                <p className="text-violet-100 mt-2">
                  Create and manage departments.
                </p>
              </motion.div>

              <motion.div
                custom={8}
                variants={cardVariants}
                initial="hidden"
                animate="visible"
                whileHover={{ y: -3, scale: 1.01 }}
                onClick={() => navigate("/holidays")}
                className="cursor-pointer rounded-3xl bg-gradient-to-br from-amber-600 to-orange-600 p-6 text-white shadow-xl"
              >
                <CalendarRange size={45} />
                <h2 className="text-2xl font-bold mt-5">Holidays</h2>
                <p className="text-amber-100 mt-2">Maintain company and national holidays.</p>
              </motion.div>

              <motion.div
                custom={9}
                variants={cardVariants}
                initial="hidden"
                animate="visible"
                whileHover={{ y: -3, scale: 1.01 }}
                onClick={() => navigate("/shifts")}
                className="cursor-pointer rounded-3xl bg-gradient-to-br from-emerald-600 to-lime-600 p-6 text-white shadow-xl"
              >
                <Sparkles size={45} />
                <h2 className="text-2xl font-bold mt-5">Shifts</h2>
                <p className="text-emerald-100 mt-2">Assign morning, evening, and custom shifts.</p>
              </motion.div>

              <motion.div
                custom={10}
                variants={cardVariants}
                initial="hidden"
                animate="visible"
                whileHover={{ y: -3, scale: 1.01 }}
                onClick={() => navigate("/tracking")}
                className="cursor-pointer rounded-3xl bg-gradient-to-br from-sky-600 to-cyan-600 p-6 text-white shadow-xl"
              >
                <MapPinned size={45} />
                <h2 className="text-2xl font-bold mt-5">Live Tracking</h2>
                <p className="text-sky-100 mt-2">Monitor latest employee location updates.</p>
              </motion.div>

            </>
          )}

        </div>

      </motion.div>
    </div>
  );
}

export default Dashboard;