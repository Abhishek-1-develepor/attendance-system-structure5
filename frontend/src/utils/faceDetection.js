import * as faceapi from "face-api.js";
import * as tf from "@tensorflow/tfjs";

const DEFAULT_MODEL_PATH = `${import.meta.env.BASE_URL}models`;
const DEFAULT_OPTIONS = {
    inputSize: 320,
    scoreThreshold: 0.35,
};

let backendSelectionPromise = null;
let faceModelsLoadingPromise = null;
let cameraStartRequest = null;
let cameraStream = null;
let cameraVideoElement = null;
let cameraRequestSequence = 0;

const normalizeModelPath = (modelUrl) => modelUrl.replace(/\/+$/, "");

// Select TensorFlow backend using the official tfjs API only.
// This does not mutate face-api.js internals or assign tf instances to faceapi.
const selectBackend = async () => {
    if (backendSelectionPromise) {
        return backendSelectionPromise;
    }

    backendSelectionPromise = (async () => {
        console.info("FaceDetection: selecting TensorFlow backend...");

        const backendCandidates = ["webgl", "cpu"];
        let lastError = null;

        for (const backend of backendCandidates) {
            try {
                if (tf.getBackend() !== backend) {
                    await tf.setBackend(backend);
                }

                await tf.ready();
                const activeBackend = tf.getBackend();
                console.info(`FaceDetection: TensorFlow backend is now ${activeBackend}`);

                if (activeBackend === backend) {
                    return activeBackend;
                }
            } catch (error) {
                lastError = error;
                console.warn(`FaceDetection: failed to initialize backend ${backend}`, error);
            }
        }

        backendSelectionPromise = null;
        throw new Error(
            lastError?.message || "TensorFlow backend initialization failed for all candidate backends"
        );
    })();

    return backendSelectionPromise;
};

export const loadFaceModels = async (modelUrl = DEFAULT_MODEL_PATH) => {
    if (faceModelsLoadingPromise) {
        return faceModelsLoadingPromise;
    }

    faceModelsLoadingPromise = (async () => {
        try {
            const selectedBackend = await selectBackend();
            console.info(`FaceDetection: using backend ${selectedBackend} for face-api model loading`);

            const normalizedUrl = normalizeModelPath(modelUrl);
            console.info(`FaceDetection: loading models from ${normalizedUrl}`);

            await Promise.all([
                faceapi.nets.tinyFaceDetector.loadFromUri(normalizedUrl),
                faceapi.nets.faceLandmark68Net.loadFromUri(normalizedUrl),
                faceapi.nets.faceRecognitionNet.loadFromUri(normalizedUrl),
            ]);

            if (
                !faceapi.nets.tinyFaceDetector.isLoaded ||
                !faceapi.nets.faceLandmark68Net.isLoaded ||
                !faceapi.nets.faceRecognitionNet.isLoaded
            ) {
                throw new Error("One or more face-api models failed to load");
            }

            console.info("FaceDetection: face-api models loaded successfully");
            return selectedBackend;
        } catch (error) {
            faceModelsLoadingPromise = null;
            throw error;
        }
    })();

    return faceModelsLoadingPromise;
};

const cleanupVideoListeners = (videoElement, listeners) => {
    listeners.forEach(({ event, handler }) => {
        videoElement.removeEventListener(event, handler);
    });
};

export const waitForVideoReady = (videoElement, timeoutMs = 8000, isCancelled = () => false) => {
    return new Promise((resolve, reject) => {
        if (!videoElement) {
            reject(new Error("Video element not available"));
            return;
        }

        const checkReady = () => {
            return (
                videoElement.readyState >= 2 &&
                videoElement.videoWidth > 0 &&
                videoElement.videoHeight > 0
            );
        };

        if (checkReady()) {
            resolve();
            return;
        }

        const startTime = performance.now();
        const listeners = [];
        let interval;

        const cleanup = () => {
            cleanupVideoListeners(videoElement, listeners);
            if (interval) clearInterval(interval);
        };

        const onReady = () => {
            if (checkReady()) {
                cleanup();
                resolve();
            }
        };

        const onError = (event) => {
            cleanup();
            reject(new Error(`Video playback error: ${event?.message || "unknown error"}`));
        };

        const onTimeout = () => {
            cleanup();
            reject(new Error("Camera did not become ready in time"));
        };

        ["loadedmetadata", "loadeddata", "canplay", "canplaythrough", "playing"].forEach((event) => {
            const handler = () => {
                if (checkReady()) {
                    onReady();
                }
            };
            listeners.push({ event, handler });
            videoElement.addEventListener(event, handler);
        });

        videoElement.addEventListener("error", onError);
        listeners.push({ event: "error", handler: onError });

        interval = setInterval(() => {
            if (isCancelled()) {
                cleanup();
                reject(new Error("Camera initialization cancelled"));
                return;
            }

            if (checkReady()) {
                onReady();
                return;
            }

            if (performance.now() - startTime > timeoutMs) {
                onTimeout();
            }
        }, 150);

    });
};

const resolveVideoElement = (videoOrRef) => videoOrRef?.current ?? videoOrRef;
const stopStreamTracks = (stream) => {
    const tracks = stream?.getTracks() || [];
    tracks.forEach((track) => {
        if (track.readyState !== "ended") {
            track.stop();
        }
    });
    if (tracks.length > 0) console.info("CAMERA_STREAM_STOPPED", { tracks: tracks.length });
};

const clearVideoStream = (videoElement, stream) => {
    if (videoElement && (!stream || videoElement.srcObject === stream)) {
        videoElement.pause();
        videoElement.srcObject = null;
    }
};

export const diagnoseCamera = async () => {
    if (!navigator.mediaDevices) {
        return { available: false, message: "navigator.mediaDevices is unavailable. Use a secure browser context." };
    }
    if (typeof navigator.mediaDevices.getUserMedia !== "function") {
        return { available: false, message: "The browser does not support camera access." };
    }
    if (typeof navigator.mediaDevices.enumerateDevices !== "function") {
        return { available: false, message: "The browser cannot enumerate camera devices." };
    }

    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputCount = devices.filter((device) => device.kind === "videoinput").length;
        console.info("CAMERA_DEVICE_DIAGNOSTIC", { videoInputCount });
        return videoInputCount > 0
            ? { available: true, videoInputCount }
            : { available: false, videoInputCount, message: "No video input device is currently available to the browser." };
    } catch (error) {
        console.warn("CAMERA_DEVICE_DIAGNOSTIC_ERROR", error);
        return { available: false, message: `Camera device enumeration failed: ${error.message || error.name}` };
    }
};

export const getCameraErrorMessage = (error) => {
    switch (error?.name) {
        case "NotAllowedError":
            return "Camera permission was denied. Allow camera access in your browser and retry.";
        case "NotFoundError":
            return error.message || "No camera was found on this device.";
        case "NotReadableError":
            return "The camera could not be opened because it may be in use by another app, browser tab, or Windows process. Close other camera apps/tabs, check Windows camera privacy settings, then retry.";
        case "OverconstrainedError":
            return "The browser could not satisfy the camera constraints. Check the available camera device and retry.";
        case "AbortError":
            return "Camera startup was interrupted. Retry camera setup.";
        case "SecurityError":
            return "Camera access is blocked by browser security settings. Use HTTPS or localhost and allow camera access.";
        default:
            return error?.message || "Unable to initialize the camera.";
    }
};

export const startCameraStream = async (videoOrRef) => {
    const videoElement = resolveVideoElement(videoOrRef);
    if (!videoElement) {
        throw new Error("Video element is not ready");
    }

    if (!videoElement.isConnected) {
        throw new Error("Video element is not attached to the document");
    }

    if (cameraStartRequest) {
        if (cameraStartRequest.videoElement === videoElement && !cameraStartRequest.cancelled) {
            console.info("CAMERA_START_SKIPPED_DUPLICATE_REQUEST", {
                requestId: cameraStartRequest.id,
            });
            return cameraStartRequest.promise;
        }

        cameraStartRequest.cancelled = true;
        console.info("CAMERA_START_REPLACEMENT_QUEUED", {
            requestId: cameraStartRequest.id,
        });
        return cameraStartRequest.promise
            .catch(() => undefined)
            .then(() => startCameraStream(videoElement));
    }

    if (cameraStream?.getTracks().some((track) => track.readyState === "live")) {
        if (cameraVideoElement === videoElement) {
            if (videoElement.srcObject !== cameraStream) {
                videoElement.srcObject = cameraStream;
            }
            console.info("CAMERA_START_SKIPPED_ALREADY_RUNNING", {
                state: "active",
            });
            if (videoElement.paused) {
                await videoElement.play();
            }
            await waitForVideoReady(videoElement);
            return cameraStream;
        }

        clearVideoStream(cameraVideoElement, cameraStream);
        stopStreamTracks(cameraStream);
        cameraStream = null;
        cameraVideoElement = null;
    } else if (cameraStream) {
        clearVideoStream(cameraVideoElement, cameraStream);
        stopStreamTracks(cameraStream);
        cameraStream = null;
        cameraVideoElement = null;
    }

    if (videoElement.srcObject) {
        stopStreamTracks(videoElement.srcObject);
        clearVideoStream(videoElement, videoElement.srcObject);
    }

    const request = {
        id: ++cameraRequestSequence,
        videoElement,
        cancelled: false,
        promise: null,
    };
    console.info("CAMERA_START_REQUEST", { requestId: request.id });

    const requestPromise = (async () => {
        let stream = null;
        try {
            const diagnostic = await diagnoseCamera();
            if (!diagnostic.available) {
                const error = new Error(diagnostic.message);
                error.name = diagnostic.videoInputCount === 0 ? "NotFoundError" : "SecurityError";
                throw error;
            }

            if (request.cancelled) {
                throw new DOMException("Camera initialization was cancelled", "AbortError");
            }

            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
            const track = stream.getVideoTracks()[0];
            console.info("CAMERA_STREAM_CREATED", {
                requestId: request.id,
                trackCount: stream.getTracks().length,
                selectedDeviceId: track?.getSettings().deviceId || null,
                readyState: track?.readyState,
                label: track?.label,
                settings: track?.getSettings(),
            });

            if (request.cancelled) {
                stopStreamTracks(stream);
                throw new DOMException("Camera initialization was cancelled", "AbortError");
            }

            const currentVideoElement = request.videoElement;
            if (!currentVideoElement?.isConnected) {
                stopStreamTracks(stream);
                throw new DOMException("Camera video element is no longer available", "AbortError");
            }

            cameraStream = stream;
            cameraVideoElement = currentVideoElement;
            currentVideoElement.srcObject = stream;
            currentVideoElement.muted = true;
            currentVideoElement.playsInline = true;
            if (currentVideoElement.paused) {
                await currentVideoElement.play();
            }
            await waitForVideoReady(currentVideoElement, 8000, () => request.cancelled);

            if (request.cancelled) {
                throw new DOMException("Camera initialization was cancelled", "AbortError");
            }
            console.info("CAMERA_START_SUCCEEDED", {
                requestId: request.id,
                activeTrackCount: stream.getTracks().filter((item) => item.readyState === "live").length,
            });
            return stream;
        } catch (error) {
            if (stream) {
                clearVideoStream(request.videoElement, stream);
                stopStreamTracks(stream);
                if (cameraStream === stream) {
                    cameraStream = null;
                    cameraVideoElement = null;
                }
            }
            if (error.name !== "AbortError") {
                console.error("CAMERA_START_ERROR", {
                    requestId: request.id,
                    name: error.name,
                    message: error.message,
                });
            } else {
                console.info("CAMERA_START_CANCELLED", { requestId: request.id });
            }
            throw error;
        } finally {
            if (cameraStartRequest === request) {
                cameraStartRequest = null;
            }
        }
    })();
    request.promise = requestPromise;
    cameraStartRequest = request;
    return requestPromise;
};

export const stopCameraStream = (videoOrRef) => {
    const videoElement = resolveVideoElement(videoOrRef);
    if (cameraStartRequest && (!videoElement || cameraStartRequest.videoElement === videoElement)) {
        cameraStartRequest.cancelled = true;
        console.info("CAMERA_START_CLEANUP_REQUESTED", {
            requestId: cameraStartRequest.id,
        });
    }

    if (videoElement) clearVideoStream(videoElement);
    if (cameraStream && (!videoElement || cameraVideoElement === videoElement)) {
        stopStreamTracks(cameraStream);
        cameraStream = null;
        cameraVideoElement = null;
    }
    if (videoElement?.srcObject) {
        stopStreamTracks(videoElement.srcObject);
        clearVideoStream(videoElement);
    }
    return cameraStartRequest?.promise.catch(() => undefined) ?? Promise.resolve();
};

export const detectFaceWithRetries = async (
    videoElement,
    { maxAttempts = 5, delayMs = 400 } = {}
) => {
    if (!videoElement) {
        throw new Error("Video element not available");
    }

    if (!faceapi.nets.tinyFaceDetector.isLoaded) {
        throw new Error("Face models are not loaded before detection");
    }

    await waitForVideoReady(videoElement, 8000);

    let lastError = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        try {
            console.info(`FaceDetection: detection attempt ${attempt}/${maxAttempts}`);

            const detection = await faceapi
                .detectSingleFace(
                    videoElement,
                    new faceapi.TinyFaceDetectorOptions(DEFAULT_OPTIONS)
                )
                .withFaceLandmarks()
                .withFaceDescriptor();

            if (detection) {
                console.info("FaceDetection: face detected", {
                    width: videoElement.videoWidth,
                    height: videoElement.videoHeight,
                    score: detection.detection.score,
                });
                return detection;
            }

            console.warn(`FaceDetection: no face detected on attempt ${attempt}`);
        } catch (error) {
            lastError = error;
            console.error(`FaceDetection: detection error on attempt ${attempt}`, error);
        }

        if (attempt < maxAttempts) {
            await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
    }

    if (lastError) {
        throw lastError;
    }

    return null;
};

export const FACE_DISTANCE_THRESHOLD = 0.65;
