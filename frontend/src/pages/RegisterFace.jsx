import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  ScanFace,
  Camera,
  Loader2,
  ShieldCheck,
} from "lucide-react";

import API from "../services/api";
import {
  detectFaceWithRetries,
  getCameraErrorMessage,
  loadFaceModels,
  startCameraStream,
  stopCameraStream,
} from "../utils/faceDetection";

function RegisterFace() {
  const [videoElement, setVideoElement] = useState(null);

  const [loading, setLoading] = useState(false);
  const [clicked, setClicked] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [cameraRetryCount, setCameraRetryCount] = useState(0);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [statusMessage, setStatusMessage] = useState("Preparing face detection...");

  useEffect(() => {
    if (!videoElement) return undefined;

    let isMounted = true;
    setCameraReady(false);

    const initializeFaceSetup = async () => {
      try {
        setStatusMessage("Loading face models...");
        console.info("RegisterFace: starting face model load");
        await loadFaceModels();
        console.info("RegisterFace: face models loaded successfully");

        if (!isMounted) return;
        setModelsLoaded(true);

        setStatusMessage("Starting camera...");
        setCameraError(false);
        console.info("RegisterFace: starting camera stream");
        await startCameraStream(videoElement);
        console.info("RegisterFace: camera stream started");

        if (!isMounted) return;

        if (videoElement.videoWidth === 0 || videoElement.videoHeight === 0) {
          throw new Error("Video element is attached but dimensions are not available after camera start");
        }

        setCameraReady(true);
        setStatusMessage("Camera ready. Position your face in the frame.");
      } catch (error) {
        console.error("RegisterFace: face setup error", error);
        if (!isMounted) return;
        setCameraError(true);
        setStatusMessage(getCameraErrorMessage(error));
      }
    };

    initializeFaceSetup();

    return () => {
      isMounted = false;
      stopCameraStream(videoElement);
    };
  }, [videoElement, cameraRetryCount]);

  const retryCamera = () => {
    setCameraReady(false);
    setCameraError(false);
    setStatusMessage("Retrying camera...");
    setCameraRetryCount((count) => count + 1);
  };

  const registerFace = async () => {
    if (loading) return;
    if (!modelsLoaded) {
      setStatusMessage("Face models are not loaded yet. Please wait.");
      return;
    }
    if (!cameraReady) {
      setStatusMessage("Camera is not ready yet. Please wait a moment.");
      return;
    }

    try {
      setClicked(true);
      setLoading(true);
      setStatusMessage("Detecting your face. Please look at the camera...");
      console.info("RegisterFace: invoking face detection");

      const detection = await detectFaceWithRetries(videoElement);

      if (!detection) {
        setStatusMessage("Face not detected. Try again with better lighting.");
        console.warn("RegisterFace: no face detected");
        alert("Face Not Detected");
        return;
      }

      const descriptor = Array.from(detection.descriptor);
      console.info("RegisterFace: face descriptor captured", { descriptorLength: descriptor.length });

      const response = await API.post("/face/register-face", { descriptor });

      setStatusMessage("Face registered successfully.");
      console.log("RegisterFace: API Response:", response.data);
      alert("✅ Face Registered Successfully");
    } catch (error) {
      console.error("RegisterFace: registration error", error);
      setStatusMessage("Registration failed. Please try again.");
      alert(error.response?.data?.message || error.message || "Registration Failed");
    } finally {
      setLoading(false);
      window.setTimeout(() => {
        setClicked(false);
      }, 500);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-black px-3 py-4 sm:px-6 sm:py-8 lg:px-8 lg:py-10">

      <motion.div
        initial={{ opacity: 0, y: 40, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-3xl overflow-hidden rounded-3xl border border-white/10 bg-white/5 shadow-2xl backdrop-blur-xl"
      >

        <div className="p-4 sm:p-6 lg:p-8">

          {/* Header */}

          <div className="text-center mb-8">

            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 shadow-xl">

              <ShieldCheck
                className="text-white"
                size={40}
              />

            </div>

            <h1 className="mt-5 text-2xl font-bold text-white sm:text-3xl lg:text-4xl">
              Register Face
            </h1>

            <p className="mt-2 text-sm text-slate-400 sm:text-base">
              Register your face for secure attendance verification.
            </p>

          </div>

          {/* Camera */}

          <motion.div
            whileHover={{ scale: 1.02 }}
            className="relative overflow-hidden rounded-3xl border-2 border-cyan-500/40 shadow-xl"
          >

            <video
              ref={setVideoElement}
              autoPlay
              muted
              playsInline
              className="h-[260px] w-full object-cover sm:h-[320px] md:h-[380px] lg:h-[450px]"
            />

            {/* Animated Border */}

            <motion.div
              animate={{
                opacity: [0.4, 1, 0.4],
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
              }}
              className="absolute inset-0 rounded-3xl border-[3px] border-cyan-400 pointer-events-none"
            />

            {/* Scanning Line */}

            <motion.div
              animate={{
                y: [-200, 450],
              }}
              transition={{
                repeat: Infinity,
                duration: 2.5,
                ease: "linear",
              }}
              className="absolute left-0 right-0 h-1 bg-cyan-400 shadow-[0_0_20px_#22d3ee]"
            />

            <div className="absolute left-3 top-3 rounded-full bg-black/50 px-3 py-2 text-sm text-white backdrop-blur sm:left-4 sm:top-4 sm:px-4">

              <div className="flex items-center gap-2">

                <Camera size={18} />

                {cameraReady ? "Camera Active" : cameraError ? "Camera Unavailable" : "Camera Starting"}

              </div>

            </div>

          </motion.div>

          {/* Instructions */}

          <div className="mt-6 rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:mt-8 sm:p-5">

            <h3 className="text-base font-semibold text-white sm:text-lg">
              Before Registering
            </h3>

            <p className="mt-3 text-sm text-cyan-300 sm:text-base">
              {statusMessage}
            </p>

            {cameraError && (
              <button
                type="button"
                onClick={retryCamera}
                className="mt-3 rounded-lg border border-cyan-400/50 px-4 py-2 text-sm font-semibold text-cyan-200 transition hover:bg-cyan-400/10"
              >
                Retry camera
              </button>
            )}

            <ul className="mt-3 space-y-2 text-sm text-slate-400 sm:text-base">
              <li>• Look directly into the camera.</li>
              <li>• Keep your face centered.</li>
              <li>• Ensure good lighting.</li>
              <li>• Remove sunglasses or masks.</li>
            </ul>

          </div>

          {/* Animated Button */}

          <motion.button
            onClick={registerFace}
            disabled={loading || !cameraReady}
            whileHover={{
              scale: 1.05,
              boxShadow: "0px 0px 30px #22d3ee",
            }}
            whileTap={{
              scale: 0.92,
            }}
            animate={
              clicked
                ? {
                    scale: [1, 1.12, 0.96, 1],
                    rotate: [0, -2, 2, 0],
                  }
                : {}
            }
            transition={{
              duration: 0.6,
              ease: "easeInOut",
            }}
            className="relative mt-6 flex w-full items-center justify-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-r from-blue-600 via-cyan-500 to-sky-500 px-4 py-4 text-base font-semibold text-white shadow-xl sm:mt-8 sm:text-lg"
          >

            {/* Shine Effect */}

            <motion.div
              initial={{ x: "-150%" }}
              animate={
                loading
                  ? {
                      x: ["-150%", "200%"],
                    }
                  : {}
              }
              transition={{
                repeat: Infinity,
                duration: 0.8,
                ease: "linear",
              }}
              className="absolute top-0 left-0 h-full w-20 rotate-12 bg-white/40 blur-xl"
            />

            {loading ? (
              <>
                <motion.div
                  animate={{
                    rotate: 360,
                  }}
                  transition={{
                    repeat: Infinity,
                    duration: 1,
                    ease: "linear",
                  }}
                >
                  <Loader2 size={22} />
                </motion.div>

                Registering...
              </>
            ) : (
              <>
                <motion.div
                  animate={
                    clicked
                      ? {
                          rotate: 360,
                          scale: [1, 1.4, 1],
                        }
                      : {}
                  }
                  transition={{
                    duration: 0.5,
                  }}
                >
                  <ScanFace size={22} />
                </motion.div>

                Register Face
              </>
            )}

          </motion.button>

        </div>

      </motion.div>

    </div>
  );
}

export default RegisterFace;