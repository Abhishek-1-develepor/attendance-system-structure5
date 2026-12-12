// import { useEffect, useRef, useState } from "react";
// import * as faceapi from "face-api.js";
// import API from "../services/api";
// import socket from "../services/socket";
// import { motion } from "framer-motion";
// import {
//   Camera,
//   MapPin,
//   CheckCircle,
//   LogOut,
//   Loader2,
//   RotateCcw,
// } from "lucide-react";
// import {
//   detectFaceWithRetries,
//   FACE_DISTANCE_THRESHOLD,
//   getCameraErrorMessage,
//   loadFaceModels,
//   startCameraStream,
//   stopCameraStream,
// } from "../utils/faceDetection";

// function Attendance() {
//   const videoRef = useRef(null);
//   const cameraOperationRef = useRef(0);
//   const cameraMountedRef = useRef(false);
//   const [loading, setLoading] = useState(false);
//   const [cameraReady, setCameraReady] = useState(false);
//   const [modelsLoaded, setModelsLoaded] = useState(false);
//   const [cameraRetryAvailable, setCameraRetryAvailable] = useState(false);
//   const [statusMessage, setStatusMessage] = useState("Preparing face verification...");
//   const [activeSession, setActiveSession] = useState(null);
//   const [, setSessionClock] = useState(Date.now());

//   const loadActiveSession = async () => {
//     try {
//       const response = await API.get("/attendance/outside-activities/open");
//       setActiveSession(response.data.activeAttendance || null);
//     } catch (error) {
//       console.error("Failed to recover active attendance", error);
//     }
//   };

//   useEffect(() => {
//     const videoElement = videoRef.current;
//     if (!videoElement) return undefined;

//     let isMounted = true;
//     cameraMountedRef.current = true;
//     const operation = ++cameraOperationRef.current;
//     setCameraReady(false);
//     setModelsLoaded(false);
//     setCameraRetryAvailable(false);

//     const initializeFaceSetup = async () => {
//       try {
//         setStatusMessage("Loading face models...");
//         console.info("Attendance: starting face model load");
//         await loadFaceModels();
//         console.info("Attendance: face models loaded successfully");

//         if (!isMounted || operation !== cameraOperationRef.current) return;
//         setModelsLoaded(true);

//         setStatusMessage("Starting camera...");
//         console.info("Attendance: starting camera stream");
//         await startCameraStream(videoElement);
//         console.info("Attendance: camera stream started");

//         if (!isMounted || operation !== cameraOperationRef.current) return;

//         if (videoElement.videoWidth === 0 || videoElement.videoHeight === 0) {
//           throw new Error("Video element is attached but dimensions are not available after camera start");
//         }

//         setCameraReady(true);
//         setStatusMessage("Camera ready. Keep your face centered.");
//       } catch (error) {
//         console.error("Attendance: face setup error", error);
//         if (!isMounted || operation !== cameraOperationRef.current) return;
//         setStatusMessage(getCameraErrorMessage(error));
//         setCameraRetryAvailable(true);
//       }
//     };

//     initializeFaceSetup();

//     return () => {
//       isMounted = false;
//       cameraMountedRef.current = false;
//       if (cameraOperationRef.current === operation) cameraOperationRef.current += 1;
//       console.info("CAMERA_SETUP_CLEANUP");
//       stopCameraStream(videoElement);
//     };
//   }, []);

//   useEffect(() => {
//     loadActiveSession();
//     const refresh = () => loadActiveSession();
//     socket.on("connect", refresh);
//     socket.on("attendance-update", refresh);
//     const timer = window.setInterval(() => setSessionClock(Date.now()), 60000);
//     return () => {
//       socket.off("connect", refresh);
//       socket.off("attendance-update", refresh);
//       window.clearInterval(timer);
//     };
//   }, []);

//   const getLocation = () => {
//     return new Promise((resolve, reject) => {
//       navigator.geolocation.getCurrentPosition(
//         (position) => {
//           resolve({
//             latitude: position.coords.latitude,
//             longitude: position.coords.longitude,
//           });
//         },
//         (error) => reject(error)
//       );
//     });
//   };

//   const verifyFace = async () => {
//     try {
//       const videoElement = videoRef.current;
//       if (!videoElement || !cameraReady) {
//         setStatusMessage("Camera is not ready yet. Please wait a moment.");
//         return false;
//       }

//       const detection = await detectFaceWithRetries(videoElement);

//       if (!detection) {
//         setStatusMessage("Face not detected. Please try again.");
//         alert("Face Not Detected");
//         return false;
//       }

//       setStatusMessage("Face detected. Verifying identity...");

//       const currentDescriptor = Array.from(detection.descriptor);

//       const savedFace = await API.get("/face/my-face");

//       if (!savedFace.data || !savedFace.data.face_descriptor) {
//         alert("No Registered Face Found");
//         return false;
//       }

//       let savedDescriptor;

//       if (typeof savedFace.data.face_descriptor === "string") {
//         try {
//           savedDescriptor = JSON.parse(savedFace.data.face_descriptor);
//         } catch {
//           savedDescriptor = savedFace.data.face_descriptor;
//         }
//       } else {
//         savedDescriptor = savedFace.data.face_descriptor;
//       }

//       const distance = faceapi.euclideanDistance(currentDescriptor, savedDescriptor);

//       console.log("Distance:", distance);

//       if (distance !== null && distance < FACE_DISTANCE_THRESHOLD) {
//         console.log("✅ Face Matched");
//         setStatusMessage("Face detected and verified.");
//         return true;
//       }

//       console.log("❌ Face Not Matched");
//       setStatusMessage("Face detected, but identity verification failed.");
//       return false;
//     } catch (error) {
//       console.error("Face Verification Error:", error);
//       return false;
//     }
//   };

//   const handleCheckIn = async () => {
//     if (loading) return;

//     try {
//       setLoading(true);

//       const matched = await verifyFace();

//       if (!matched) {
//         alert("Face Verification Failed");
//         return;
//       }

//       const location = await getLocation();

//       const res = await API.post("/attendance/check-in", location);

//       await loadActiveSession();
//       alert(res.data.message);
//     } catch (error) {
//       console.error(error);

//       alert(error.response?.data?.message || "Check-In Failed");
//     } finally {
//       setLoading(false);
//     }
//   };

//   const handleCheckOut = async () => {
//     if (loading) return;

//     try {
//       setLoading(true);

//       const matched = await verifyFace();

//       if (!matched) {
//         alert("Face Verification Failed");
//         return;
//       }

//       const res = await API.put("/attendance/check-out");

//       await loadActiveSession();
//       alert(res.data.message);
//     } catch (error) {
//       console.error(error);

//       alert(error.response?.data?.message || "Check-Out Failed");
//     } finally {
//       setLoading(false);
//     }
//   };

//   const retryCamera = async () => {
//     if (!cameraMountedRef.current) return;
//     const operation = ++cameraOperationRef.current;
//     const videoElement = videoRef.current;
//     setCameraReady(false);
//     setCameraRetryAvailable(false);
//     setStatusMessage("Starting camera...");

//     try {
//       await stopCameraStream(videoElement);
//       if (!cameraMountedRef.current || operation !== cameraOperationRef.current) return;
//       await startCameraStream(videoElement);
//       if (!cameraMountedRef.current || operation !== cameraOperationRef.current) return;
//       setCameraReady(true);
//       setStatusMessage("Camera ready. Keep your face centered.");
//     } catch (error) {
//       console.error("Attendance: camera retry failed", error);
//       if (!cameraMountedRef.current || operation !== cameraOperationRef.current) return;
//       setStatusMessage(getCameraErrorMessage(error));
//       setCameraRetryAvailable(true);
//     }
//   };

//   return (
//     <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-black flex items-center justify-center px-3 py-4 sm:px-6 sm:py-8 lg:px-8 lg:py-10">

//       <motion.div
//         initial={{ opacity: 0, y: 40, scale: .95 }}
//         animate={{ opacity: 1, y: 0, scale: 1 }}
//         transition={{ duration: .6 }}
//         className="w-full max-w-3xl rounded-3xl border border-white/10 bg-white/5 backdrop-blur-xl shadow-2xl overflow-hidden"
//       >

//         <div className="p-4 sm:p-6 lg:p-8">

//           <motion.div
//             initial={{ y: -20, opacity: 0 }}
//             animate={{ y: 0, opacity: 1 }}
//             className="text-center mb-8"
//           >
//             <div className="mx-auto w-20 h-20 rounded-full bg-blue-600/20 flex items-center justify-center mb-4">
//               <Camera className="w-10 h-10 text-blue-400" />
//             </div>

//             <h1 className="text-2xl font-bold text-white sm:text-3xl lg:text-4xl">
//               Face Attendance
//             </h1>

//             <p className="mt-2 text-sm text-slate-400 sm:text-base">
//               Verify your face to Check-In or Check-Out
//             </p>
//           </motion.div>

//           <motion.div
//             whileHover={{ scale: 1.02 }}
//             className="relative rounded-2xl overflow-hidden border-2 border-blue-500/30 shadow-xl"
//           >

//             <video
//               ref={videoRef}
//               autoPlay
//               muted
//               playsInline
//               className="h-[260px] w-full object-cover sm:h-[320px] md:h-[380px] lg:h-[420px]"
//             />

//             <motion.div
//               animate={{
//                 opacity: [0.4, 1, 0.4],
//               }}
//               transition={{
//                 duration: 2,
//                 repeat: Infinity,
//               }}
//               className="absolute inset-0 border-[3px] border-blue-500 rounded-2xl pointer-events-none"
//             />

//           </motion.div>

//           {cameraRetryAvailable && (
//             <button
//               type="button"
//               onClick={retryCamera}
//               className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/20 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/10"
//             >
//               <RotateCcw size={16} />
//               Retry Camera
//             </button>
//           )}

//           <div className="mt-6 grid gap-3 sm:mt-8 sm:grid-cols-2 sm:gap-6">

//             <motion.button
//               whileHover={{
//                 scale: 1.04,
//                 y: -3,
//               }}
//               whileTap={{ scale: .96 }}
//               disabled={loading || !modelsLoaded || !cameraReady}
//               onClick={handleCheckIn}
//               className="group rounded-2xl bg-gradient-to-r from-green-500 to-emerald-600 px-3 py-4 font-semibold text-white shadow-lg transition-all hover:from-green-400 hover:to-emerald-500 disabled:cursor-not-allowed disabled:opacity-70"
//             >

//               <div className="flex items-center justify-center gap-3">

//                 {loading ? (
//                   <Loader2 className="animate-spin" />
//                 ) : (
//                   <CheckCircle className="group-hover:scale-110 transition" />
//                 )}

//                 {loading ? "Processing..." : "Check In"}

//               </div>

//             </motion.button>

//             <motion.button
//               whileHover={{
//                 scale: 1.04,
//                 y: -3,
//               }}
//               whileTap={{ scale: .96 }}
//               disabled={loading || !modelsLoaded || !cameraReady}
//               onClick={handleCheckOut}
//               className="group rounded-2xl bg-gradient-to-r from-red-500 to-rose-600 px-3 py-4 font-semibold text-white shadow-lg transition-all hover:from-red-400 hover:to-rose-500 disabled:cursor-not-allowed disabled:opacity-70"
//             >

//               <div className="flex items-center justify-center gap-3">

//                 {loading ? (
//                   <Loader2 className="animate-spin" />
//                 ) : (
//                   <LogOut className="group-hover:translate-x-1 transition" />
//                 )}

//                 {loading ? "Processing..." : "Check Out"}

//               </div>

//             </motion.button>

//           </div>

//           {activeSession && (
//             <div className="mt-6 rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-4 text-sm text-slate-200">
//               <div className="flex flex-wrap justify-between gap-2"><strong>Active attendance</strong><span>{activeSession.status}</span></div>
//               <p className="mt-1">Checked in: {new Date(activeSession.check_in).toLocaleString()}</p>
//               <p>Current activity: {activeSession.currentActivity || "Working"}</p>
//               <p>Working duration: {activeSession.check_in ? `${Math.floor(Math.max(0, Date.now() - new Date(activeSession.check_in).getTime()) / 3600000)}h ${Math.floor((Math.max(0, Date.now() - new Date(activeSession.check_in).getTime()) / 60000) % 60)}m` : "-"}</p>
//             </div>
//           )}

//           <motion.div
//             initial={{ opacity: 0 }}
//             animate={{ opacity: 1 }}
//             transition={{ delay: .7 }}
//             className="mt-6 rounded-xl border border-white/10 bg-slate-800/50 p-4 sm:mt-8"
//           >

//             <div className="flex items-center gap-3 text-slate-300">
//               <MapPin className="text-blue-400" size={20} />
//               <span className="text-sm sm:text-base">
//                 {statusMessage}
//               </span>
//             </div>

//           </motion.div>

//         </div>

//       </motion.div>

//     </div>
//   );
// }

// export default Attendance;


import { useCallback, useEffect, useRef, useState } from "react";
import * as faceapi from "face-api.js";
import API from "../services/api";
import socket from "../services/socket";
import { motion } from "framer-motion";
import {
  Camera,
  MapPin,
  CheckCircle,
  LogOut,
  Loader2,
  RotateCcw,
  ScanFace,
  ShieldCheck,
  Clock3,
  Wifi,
  AlertCircle,
  UserCheck,
  Activity,
} from "lucide-react";

import {
  detectFaceWithRetries,
  FACE_DISTANCE_THRESHOLD,
  getCameraErrorMessage,
  loadFaceModels,
  startCameraStream,
  stopCameraStream,
} from "../utils/faceDetection";

const formatDuration = (checkIn) => {
  if (!checkIn) return "—";

  const start = new Date(checkIn).getTime();

  if (Number.isNaN(start)) return "—";

  const elapsed = Math.max(0, Date.now() - start);
  const hours = Math.floor(elapsed / 3600000);
  const minutes = Math.floor((elapsed % 3600000) / 60000);

  return `${hours}h ${minutes}m`;
};

const formatDateTime = (value) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

function StatusIndicator({ ready, label }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={`h-2 w-2 rounded-full ${
          ready
            ? "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.6)]"
            : "bg-amber-400"
        }`}
      />
      <span className="text-xs text-slate-400">{label}</span>
    </div>
  );
}

function Attendance() {
  const videoRef = useRef(null);
  const cameraOperationRef = useRef(0);
  const cameraMountedRef = useRef(false);

  const [loading, setLoading] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [cameraRetryAvailable, setCameraRetryAvailable] = useState(false);
  const [statusMessage, setStatusMessage] = useState(
    "Preparing face verification..."
  );
  const [activeSession, setActiveSession] = useState(null);
  const [sessionClock, setSessionClock] = useState(Date.now());

  const [verificationState, setVerificationState] = useState("idle");

  const loadActiveSession = useCallback(async () => {
    try {
      const response = await API.get("/attendance/outside-activities/open");
      setActiveSession(response.data.activeAttendance || null);
    } catch (error) {
      console.error("Failed to recover active attendance", error);
    }
  }, []);

  // Face models and camera initialization
  useEffect(() => {
    const videoElement = videoRef.current;

    if (!videoElement) return undefined;

    let isMounted = true;

    cameraMountedRef.current = true;

    const operation = ++cameraOperationRef.current;

    setCameraReady(false);
    setModelsLoaded(false);
    setCameraRetryAvailable(false);

    const initializeFaceSetup = async () => {
      try {
        setStatusMessage("Loading face recognition models...");

        await loadFaceModels();

        if (!isMounted || operation !== cameraOperationRef.current) return;

        setModelsLoaded(true);
        setStatusMessage("Face models loaded. Starting camera...");

        await startCameraStream(videoElement);

        if (!isMounted || operation !== cameraOperationRef.current) return;

        if (
          videoElement.videoWidth === 0 ||
          videoElement.videoHeight === 0
        ) {
          throw new Error(
            "Video dimensions are not available after camera start."
          );
        }

        setCameraReady(true);
        setStatusMessage("Camera ready. Keep your face centered.");
      } catch (error) {
        console.error("Attendance face setup error:", error);

        if (!isMounted || operation !== cameraOperationRef.current) return;

        setStatusMessage(getCameraErrorMessage(error));
        setCameraRetryAvailable(true);
      }
    };

    initializeFaceSetup();

    return () => {
      isMounted = false;
      cameraMountedRef.current = false;

      if (cameraOperationRef.current === operation) {
        cameraOperationRef.current += 1;
      }

      stopCameraStream(videoElement);
    };
  }, []);

  // Recover active session and listen for attendance updates
  useEffect(() => {
    loadActiveSession();

    const refresh = () => loadActiveSession();

    socket.on("connect", refresh);
    socket.on("attendance-update", refresh);

    const timer = window.setInterval(() => {
      setSessionClock(Date.now());
    }, 60000);

    return () => {
      socket.off("connect", refresh);
      socket.off("attendance-update", refresh);
      window.clearInterval(timer);
    };
  }, [loadActiveSession]);

  const getLocation = () => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation is not supported by this browser."));
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
        },
        (error) => {
          reject(error);
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 0,
        }
      );
    });
  };

  // Face verification
  const verifyFace = async () => {
    try {
      const videoElement = videoRef.current;

      if (!videoElement || !cameraReady || !modelsLoaded) {
        setStatusMessage("Camera is not ready yet. Please wait.");
        return false;
      }

      setVerificationState("scanning");
      setStatusMessage("Scanning your face...");

      const detection = await detectFaceWithRetries(videoElement);

      if (!detection) {
        setVerificationState("failed");
        setStatusMessage("Face not detected. Keep your face centered.");
        return false;
      }

      setVerificationState("verifying");
      setStatusMessage("Face detected. Verifying your identity...");

      const currentDescriptor = Array.from(detection.descriptor);

      const savedFace = await API.get("/face/my-face");

      if (!savedFace.data || !savedFace.data.face_descriptor) {
        setVerificationState("failed");
        setStatusMessage("No registered face found. Please register first.");
        return false;
      }

      let savedDescriptor;

      if (typeof savedFace.data.face_descriptor === "string") {
        try {
          savedDescriptor = JSON.parse(
            savedFace.data.face_descriptor
          );
        } catch {
          savedDescriptor = savedFace.data.face_descriptor;
        }
      } else {
        savedDescriptor = savedFace.data.face_descriptor;
      }

      if (
        !Array.isArray(savedDescriptor) ||
        savedDescriptor.length !== currentDescriptor.length ||
        !savedDescriptor.every(Number.isFinite)
      ) {
        setVerificationState("failed");
        setStatusMessage("Registered face data is invalid.");
        return false;
      }

      const distance = faceapi.euclideanDistance(
        currentDescriptor,
        savedDescriptor
      );

      console.log("Face distance:", distance);

      if (
        Number.isFinite(distance) &&
        distance < FACE_DISTANCE_THRESHOLD
      ) {
        setVerificationState("success");
        setStatusMessage("Identity verified successfully.");
        return true;
      }

      setVerificationState("failed");
      setStatusMessage("Face detected, but identity verification failed.");

      return false;
    } catch (error) {
      console.error("Face verification error:", error);

      setVerificationState("failed");
      setStatusMessage(
        error.response?.data?.message ||
          "Face verification failed. Please try again."
      );

      return false;
    }
  };

  // Check In
  const handleCheckIn = async () => {
    if (loading) return;

    try {
      setLoading(true);

      const matched = await verifyFace();

      if (!matched) return;

      setStatusMessage("Face verified. Getting your location...");

      const location = await getLocation();

      setStatusMessage("Location received. Processing check-in...");

      const response = await API.post(
        "/attendance/check-in",
        location
      );

      await loadActiveSession();

      setStatusMessage(response.data.message || "Check-in successful.");
      setVerificationState("success");
    } catch (error) {
      console.error("Check-in error:", error);

      setStatusMessage(
        error.response?.data?.message ||
          error.message ||
          "Check-in failed."
      );
    } finally {
      setLoading(false);
    }
  };

  // Check Out
  const handleCheckOut = async () => {
    if (loading) return;

    try {
      setLoading(true);

      const matched = await verifyFace();

      if (!matched) return;

      setStatusMessage("Face verified. Processing check-out...");

      const response = await API.put("/attendance/check-out");

      await loadActiveSession();

      setStatusMessage(response.data.message || "Check-out successful.");
      setVerificationState("success");
    } catch (error) {
      console.error("Check-out error:", error);

      setStatusMessage(
        error.response?.data?.message || "Check-out failed."
      );
    } finally {
      setLoading(false);
    }
  };

  // Retry camera
  const retryCamera = async () => {
    if (!cameraMountedRef.current) return;

    const operation = ++cameraOperationRef.current;
    const videoElement = videoRef.current;

    setCameraReady(false);
    setCameraRetryAvailable(false);
    setStatusMessage("Restarting camera...");

    try {
      await stopCameraStream(videoElement);

      if (
        !cameraMountedRef.current ||
        operation !== cameraOperationRef.current
      ) {
        return;
      }

      await startCameraStream(videoElement);

      if (
        !cameraMountedRef.current ||
        operation !== cameraOperationRef.current
      ) {
        return;
      }

      setCameraReady(true);
      setStatusMessage("Camera ready. Keep your face centered.");
    } catch (error) {
      console.error("Camera retry error:", error);

      if (
        !cameraMountedRef.current ||
        operation !== cameraOperationRef.current
      ) {
        return;
      }

      setStatusMessage(getCameraErrorMessage(error));
      setCameraRetryAvailable(true);
    }
  };

  const isReady = cameraReady && modelsLoaded && !loading;

  const statusColor =
    verificationState === "success"
      ? "text-emerald-400"
      : verificationState === "failed"
        ? "text-rose-400"
        : "text-cyan-400";

  return (
    <div className="min-h-screen min-w-0 bg-slate-950 px-3 py-5 text-white sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto w-full max-w-6xl">

        {/* Page heading */}
        <motion.div
          initial={{ opacity: 0, y: -15 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wider text-cyan-400">
              <Activity size={15} />
              ATTENDANCE MANAGEMENT
            </div>

            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Face Attendance
            </h1>

            <p className="mt-2 text-sm text-slate-400">
              Securely mark your attendance using face verification.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start rounded-full border border-slate-700 bg-slate-900 px-3 py-2">
            <Wifi size={15} className="text-emerald-400" />
            <span className="text-xs font-medium text-slate-300">
              Secure verification
            </span>
          </div>
        </motion.div>

        <div className="grid items-start gap-5 lg:grid-cols-[1.5fr_0.8fr]">

          {/* Camera panel */}
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="min-w-0 overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/70 shadow-2xl shadow-black/20"
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-400">
                  <Camera size={20} />
                </div>

                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Camera verification
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Position your face inside the frame
                  </p>
                </div>
              </div>

              <StatusIndicator
                ready={cameraReady}
                label={cameraReady ? "Camera ready" : "Connecting"}
              />
            </div>

            <div className="relative m-3 overflow-hidden rounded-2xl border border-slate-700 bg-black sm:m-5">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="h-[260px] w-full bg-black object-cover sm:h-[380px] lg:h-[440px]"
              />

              {/* Face scan overlay */}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative flex h-48 w-40 items-center justify-center rounded-[48%] border-2 border-cyan-400/70 shadow-[0_0_35px_rgba(34,211,238,0.12)] sm:h-64 sm:w-52">
                  <motion.div
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{
                      duration: 2.2,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="absolute inset-0 rounded-[48%] border border-cyan-300/40"
                  />

                  <ScanFace
                    size={42}
                    className="text-cyan-300/70"
                    strokeWidth={1.2}
                  />

                  <motion.div
                    animate={{ y: [-65, 65, -65] }}
                    transition={{
                      duration: 3,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    className="absolute left-3 right-3 top-1/2 h-px bg-cyan-300/80 shadow-[0_0_12px_rgba(34,211,238,0.9)]"
                  />
                </div>
              </div>

              {!cameraReady && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 px-5 text-center backdrop-blur-sm">
                  <Loader2 className="mb-3 animate-spin text-cyan-400" size={32} />

                  <p className="text-sm font-semibold text-white">
                    Preparing camera
                  </p>

                  <p className="mt-2 max-w-xs text-xs leading-5 text-slate-400">
                    {statusMessage}
                  </p>
                </div>
              )}

              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                <span className="rounded-lg border border-white/10 bg-black/50 px-3 py-1.5 text-[10px] font-medium text-slate-200 backdrop-blur-md">
                  FACE SCAN AREA
                </span>

                <span className="rounded-lg border border-cyan-400/20 bg-cyan-400/10 px-3 py-1.5 text-[10px] font-medium text-cyan-300 backdrop-blur-md">
                  {verificationState === "scanning"
                    ? "SCANNING"
                    : verificationState === "verifying"
                      ? "VERIFYING"
                      : verificationState === "success"
                        ? "VERIFIED"
                        : "READY"}
                </span>
              </div>
            </div>

            <div className="px-4 pb-5 sm:px-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-4">
                  <StatusIndicator
                    ready={modelsLoaded}
                    label={modelsLoaded ? "Face models loaded" : "Loading models"}
                  />

                  <StatusIndicator
                    ready={cameraReady}
                    label={cameraReady ? "Camera connected" : "Camera pending"}
                  />
                </div>

                {cameraRetryAvailable && (
                  <button
                    type="button"
                    onClick={retryCamera}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-white transition hover:border-cyan-400/40 hover:bg-slate-700"
                  >
                    <RotateCcw size={15} />
                    Retry camera
                  </button>
                )}
              </div>
            </div>
          </motion.section>

          {/* Attendance actions */}
          <motion.aside
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.45, delay: 0.1 }}
            className="min-w-0 space-y-5"
          >
            <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-4 shadow-xl sm:p-5">
              <div className="mb-5">
                <h2 className="text-base font-semibold text-white">
                  Attendance actions
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Verify your identity before marking attendance.
                </p>
              </div>

              <div className="space-y-3">
                <motion.button
                  whileHover={isReady ? { y: -2 } : {}}
                  whileTap={isReady ? { scale: 0.98 } : {}}
                  type="button"
                  disabled={!isReady}
                  onClick={handleCheckIn}
                  className="flex w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 px-4 py-4 text-sm font-semibold text-white shadow-lg shadow-emerald-950/30 transition hover:from-emerald-400 hover:to-green-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 size={19} className="animate-spin" />
                  ) : (
                    <CheckCircle size={19} />
                  )}
                  {loading ? "Processing..." : "Check In"}
                </motion.button>

                <motion.button
                  whileHover={isReady ? { y: -2 } : {}}
                  whileTap={isReady ? { scale: 0.98 } : {}}
                  type="button"
                  disabled={!isReady}
                  onClick={handleCheckOut}
                  className="flex w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-rose-500 to-red-600 px-4 py-4 text-sm font-semibold text-white shadow-lg shadow-rose-950/30 transition hover:from-rose-400 hover:to-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 size={19} className="animate-spin" />
                  ) : (
                    <LogOut size={19} />
                  )}
                  {loading ? "Processing..." : "Check Out"}
                </motion.button>
              </div>

              <div className="mt-5 flex items-start gap-3 rounded-xl border border-cyan-400/10 bg-cyan-400/5 p-3">
                <ShieldCheck size={19} className="mt-0.5 shrink-0 text-cyan-400" />

                <p className="text-xs leading-5 text-slate-400">
                  Your face is verified before attendance is submitted.
                  Location permission is required during check-in.
                </p>
              </div>
            </div>

            {/* Active session */}
            <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Active attendance
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Your current work session
                  </p>
                </div>

                <span
                  className={`rounded-full px-3 py-1 text-[10px] font-semibold ${
                    activeSession
                      ? "border border-emerald-400/20 bg-emerald-400/10 text-emerald-400"
                      : "border border-slate-700 bg-slate-800 text-slate-400"
                  }`}
                >
                  {activeSession ? "ACTIVE" : "NO ACTIVE SESSION"}
                </span>
              </div>

              {activeSession ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                    <p className="text-xs text-slate-500">Checked in at</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {formatDateTime(activeSession.check_in)}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                      <div className="flex items-center gap-2 text-slate-500">
                        <Clock3 size={14} />
                        <span className="text-[10px]">Duration</span>
                      </div>

                      <p className="mt-2 text-lg font-bold text-cyan-300">
                        {formatDuration(activeSession.check_in)}
                      </p>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                      <div className="flex items-center gap-2 text-slate-500">
                        <Activity size={14} />
                        <span className="text-[10px]">Activity</span>
                      </div>

                      <p className="mt-2 truncate text-sm font-semibold text-white">
                        {activeSession.currentActivity || "Working"}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/40 px-4 py-7 text-center">
                  <UserCheck size={26} className="mb-2 text-slate-600" />
                  <p className="text-sm font-medium text-slate-300">
                    No active session
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Your attendance details will appear here after check-in.
                  </p>
                </div>
              )}
            </div>
          </motion.aside>
        </div>

        {/* Verification status */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
          className="mt-5 flex flex-col gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
        >
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-800">
              {verificationState === "failed" ? (
                <AlertCircle size={19} className="text-rose-400" />
              ) : verificationState === "success" ? (
                <CheckCircle size={19} className="text-emerald-400" />
              ) : (
                <MapPin size={19} className="text-cyan-400" />
              )}
            </div>

            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-300">
                Verification status
              </p>

              <p className={`mt-1 break-words text-sm ${statusColor}`}>
                {statusMessage}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck size={15} className="text-cyan-400" />
            Secure attendance process
          </div>
        </motion.div>

      </div>
    </div>
  );
}

export default Attendance;
