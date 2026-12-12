// import { useEffect, useState, useContext } from "react";
// import { useNavigate } from "react-router-dom";
// import { AuthContext } from "../context/AuthContext";
// import API from "../services/api";
// import socket from "../services/socket";
// import { Bell } from "lucide-react";

// function Notifications() {
//   const navigate = useNavigate();

//   const [notifications, setNotifications] = useState([]);
//   const [unreadCount, setUnreadCount] = useState(0);
//   const [open, setOpen] = useState(false);

//   const loadNotifications = async () => {
//     try {
//       const res = await API.get("/notifications");

//       setNotifications(res.data || []);

//       const unread =
//         res.data?.filter((n) => n.is_read === 0).length || 0;

//       setUnreadCount(unread);
//     } catch (err) {
//       console.error("Failed to load notifications", err);
//     }
//   };

//   const loadUnread = async () => {
//     try {
//       const res = await API.get("/notifications/unread-count");
//       setUnreadCount(res.data.unread || 0);
//     } catch (err) {
//       console.error("Failed to load unread count", err);
//     }
//   };

//   useEffect(() => {
//     loadNotifications();

//     socket.on("notification", () => {
//       loadNotifications();
//     });

//     socket.on("admin-notification", () => {
//       loadNotifications();
//     });

//     return () => {
//       socket.off("notification");
//       socket.off("admin-notification");
//     };
//   }, []);

//   const markRead = async (id) => {
//     try {
//       await API.put(`/notifications/${id}/read`);
//       await loadNotifications();
//     } catch (err) {
//       console.error(err);
//     }
//   };

//   const markAllRead = async () => {
//     try {
//       const unread = notifications.filter(
//         (n) => n.is_read === 0
//       );

//       await Promise.all(
//         unread.map((n) =>
//           API.put(`/notifications/${n.id}/read`)
//         )
//       );

//       await loadNotifications();
//     } catch (err) {
//       console.error(err);
//     }
//   };

//   const { user } = useContext(AuthContext);

//   const handleNotificationClick = async (n) => {
//     try {
//       if (n.is_read === 0) {
//         await API.put(`/notifications/${n.id}/read`);
//       }
//     } catch (err) {
//       console.error(err);
//     }

//     // If this is a leave-related notification and has a related_id, navigate accordingly
//     if (n.notification_type && n.notification_type.includes("leave") && n.related_id) {
//       // If current user is admin, navigate to admin leave page
//       if (user && user.role === "admin") {
//         navigate(`/admin/leaves?highlight=${n.related_id}`);
//       } else {
//         // Employee: navigate to employee leaves page and open details modal
//         // pass open flag so Leaves page knows to fetch and open details
//         navigate(`/leaves?highlight=${n.related_id}&open=1`);
//       }
//       return;
//     }

//     setOpen(false);
//   };

//   return (
//     <div className="relative">
//       <button
//         onClick={async () => {
//           const opening = !open;

//           setOpen(opening);

//           if (opening) {
//             await markAllRead();
//             loadNotifications();
//             loadUnread();
//           }
//         }}
//         className="relative inline-flex items-center gap-2 rounded-xl bg-white/5 px-4 py-2 text-sm text-white"
//       >
//         <Bell size={18} />

//         {unreadCount > 0 && (
//           <span className="absolute -top-1 -right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs font-semibold text-white">
//             {unreadCount}
//           </span>
//         )}
//       </button>

//       {open && (
//         <div className="absolute right-0 z-50 mt-2 w-80 max-w-sm rounded-lg border border-white/10 bg-white/5 p-3 shadow-xl backdrop-blur-lg">
//           <h4 className="mb-2 text-sm font-semibold text-white">
//             Notifications
//           </h4>

//           <div className="flex max-h-64 flex-col gap-2 overflow-auto">
//             {notifications.length === 0 && (
//               <div className="text-slate-400">
//                 No notifications
//               </div>
//             )}

//             {notifications.map((n) => (
//               <div
//                 key={n.id}
//                 onClick={() =>
//                   handleNotificationClick(n)
//                 }
//                 className={`cursor-pointer rounded-md p-2 ${
//                   n.is_read
//                     ? "bg-transparent"
//                     : "bg-white/5"
//                 }`}
//               >
//                 <div className="flex items-center justify-between">
//                   <div className="text-sm font-semibold text-white">
//                     {n.title}
//                   </div>

//                   {!n.is_read && (
//                     <button
//                       onClick={(e) => {
//                         e.stopPropagation();
//                         markRead(n.id);
//                       }}
//                       className="text-xs text-cyan-300"
//                     >
//                       Mark read
//                     </button>
//                   )}
//                 </div>

//                 <div className="mt-1 text-xs text-slate-300">
//                   {n.message}
//                 </div>

//                 <div className="mt-2 text-[11px] text-slate-400">
//                   {new Date(
//                     n.created_at
//                   ).toLocaleString()}
//                 </div>
//               </div>
//             ))}
//           </div>
//         </div>
//       )}
//     </div>
//   );
// }

// export default Notifications;

import { useCallback, useEffect, useState, useContext } from "react";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import API from "../services/api";
import socket from "../services/socket";
import { Bell } from "lucide-react";

function Notifications() {
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async () => {
    setError("");
    try {
      const res = await API.get("/notifications");
      const data = Array.isArray(res.data) ? res.data : [];
      setNotifications(data);
      setUnreadCount(data.filter((n) => !n.is_read).length);
    } catch (err) {
      console.error("Failed to load notifications", err);
      setError(err.response?.data?.message || "Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();

    socket.on("notification", loadNotifications);
    socket.on("admin-notification", loadNotifications);
    socket.on("connect", loadNotifications);

    return () => {
      socket.off("notification", loadNotifications);
      socket.off("admin-notification", loadNotifications);
      socket.off("connect", loadNotifications);
    };
  }, [loadNotifications]);

  const markRead = async (id) => {
    setError("");
    try {
      await API.put(`/notifications/${id}/read`);

      setNotifications((prev) =>
        prev.map((n) =>
          n.id === id
            ? { ...n, is_read: 1 }
            : n
        )
      );

      setUnreadCount((prev) => Math.max(prev - 1, 0));
    } catch (err) {
      console.error("Failed to mark notification as read", err);
      setError(err.response?.data?.message || "Unable to update notification.");
    }
  };

  const markAllRead = async () => {
    setError("");
    try {
      const unread = notifications.filter((n) => !n.is_read);

      await Promise.all(
        unread.map((n) =>
          API.put(`/notifications/${n.id}/read`)
        )
      );

      setNotifications((prev) =>
        prev.map((n) => ({
          ...n,
          is_read: 1,
        }))
      );

      setUnreadCount(0);
    } catch (err) {
      console.error("Failed to mark all notifications as read", err);
      setError(err.response?.data?.message || "Unable to update notifications.");
    }
  };

  const handleNotificationClick = async (n) => {
    if (!n.is_read) {
      await markRead(n.id);
    }

    setOpen(false);

    if (
      n.notification_type &&
      n.notification_type.includes("leave") &&
      n.related_id
    ) {
      if (user?.role === "admin") {
        navigate(`/admin/leaves?highlight=${n.related_id}`);
      } else {
        navigate(`/leaves?highlight=${n.related_id}&open=1`);
      }
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        onClick={() => setOpen(!open)}
        className="relative inline-flex items-center gap-2 rounded-xl bg-white/5 px-4 py-2 text-sm text-white"
      >
        <Bell size={18} />

        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs font-semibold text-white">
            {unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-lg border border-white/10 bg-[#1e293b] p-3 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-sm font-semibold text-white">
              Notifications
            </h4>

            {unreadCount > 0 && (
              <button
                onClick={markAllRead}
                className="text-xs text-cyan-400 hover:text-cyan-300"
              >
                Mark All Read
              </button>
            )}
          </div>

          {error && <div role="alert" className="mb-2 rounded-md bg-rose-500/10 p-2 text-xs text-rose-200">{error} <button type="button" onClick={loadNotifications} className="ml-1 underline">Retry</button></div>}

          <div className="max-h-72 space-y-2 overflow-y-auto">
            {loading ? (
              <div className="py-6 text-center text-sm text-slate-400">Loading notifications…</div>
            ) : notifications.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-400">
                No notifications
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => handleNotificationClick(n)}
                  className={`cursor-pointer rounded-lg border p-3 transition ${
                    n.is_read
                      ? "border-slate-700 bg-slate-800"
                      : "border-cyan-500 bg-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="font-medium text-white">
                      {n.title}
                    </div>

                    {!n.is_read && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          markRead(n.id);
                        }}
                        className="text-xs text-cyan-400 hover:text-cyan-300"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>

                  <div className="mt-1 text-sm text-slate-300">
                    {n.message}
                  </div>

                  <div className="mt-2 text-[11px] text-slate-500">
                    {n.created_at
                      ? new Date(n.created_at).toLocaleString()
                      : ""}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default Notifications;