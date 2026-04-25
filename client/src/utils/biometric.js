/**
 * client/src/utils/biometric.js
 * ──────────────────────────────
 * Biometric simulation utilities.
 *
 * In production, replace with:
 *   - WebAuthn / FIDO2 for hardware-backed biometrics
 *   - FaceIO or BioID API for face recognition
 *   - DigitalPersona SDK for fingerprint readers
 *
 * This module simulates biometric capture and produces
 * a SHA-256 hash that is safe to send to the server.
 *
 * CRITICAL: Raw biometric data NEVER leaves the browser.
 *           Only the SHA-256 hash is transmitted.
 */

/**
 * Compute SHA-256 hash of arbitrary data
 * @param {string|Uint8Array} data
 * @returns {Promise<string>} hex string
 */
export async function sha256(data) {
  const encoder = new TextEncoder();
  const buffer =
    typeof data === "string" ? encoder.encode(data) : data;
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Simulate fingerprint capture
 *
 * In a real system this would:
 *   1. Access fingerprint reader via WebAuthn navigator.credentials.get()
 *   2. Extract the fingerprint template
 *   3. Hash it locally
 *
 * Here we use the device's canvas fingerprint + user agent + screen data
 * as a deterministic but device-unique proxy.
 *
 * @returns {Promise<{ hash: string, type: 'fingerprint', confidence: number }>}
 */
export async function captureFingerprint() {
  // Simulate capture delay (real scanner takes ~500ms)
  await delay(800);

  // In simulation: derive a stable hash from browser environment
  // This creates a consistent "biometric" for demo purposes
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  canvas.width = 200;
  canvas.height = 50;

  ctx.textBaseline = "top";
  ctx.font = "14px 'Arial'";
  ctx.fillStyle = "#f60";
  ctx.fillRect(125, 1, 62, 20);
  ctx.fillStyle = "#069";
  ctx.fillText(navigator.userAgent, 2, 15);
  ctx.fillStyle = "rgba(102, 204, 0, 0.7)";
  ctx.fillText(
    navigator.userAgent,
    4,
    17
  );

  const canvasData = canvas.toDataURL();

  const deviceData = [
    canvasData,
    navigator.language,
    screen.colorDepth,
    screen.width + "x" + screen.height,
    new Date().getTimezoneOffset(),
    navigator.hardwareConcurrency,
  ].join("|");

  const hash = await sha256(deviceData);

  return {
    hash,
    type: "fingerprint",
    confidence: 0.98,
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Simulate face recognition capture
 *
 * In production would use:
 *   - getUserMedia() to capture webcam frame
 *   - Face embedding model (e.g., FaceNet via TensorFlow.js)
 *   - Hash the embedding vector
 *
 * @returns {Promise<{ hash: string, type: 'face', confidence: number }>}
 */
export async function captureFaceRecognition() {
  // Simulate ML model inference delay
  await delay(1500);

  // For simulation: use combination of screen + platform as proxy
  const deviceSignal = [
    navigator.platform,
    navigator.language,
    screen.availWidth,
    screen.availHeight,
    window.devicePixelRatio,
    navigator.hardwareConcurrency || 4,
  ].join("-");

  const hash = await sha256(deviceSignal + "_face_biometric");

  return {
    hash,
    type: "face",
    confidence: 0.95,
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Main biometric capture function
 * @param {'fingerprint'|'face'} type
 * @param {Function} [onProgress] - Progress callback (0-100)
 */
export async function captureBiometric(type = "fingerprint", onProgress) {
  const steps = [
    { msg: "Initializing sensor...", progress: 10, delay: 300 },
    { msg: "Capturing sample...", progress: 40, delay: 500 },
    { msg: "Processing data...", progress: 70, delay: 400 },
    { msg: "Generating hash...", progress: 90, delay: 300 },
    { msg: "Complete", progress: 100, delay: 100 },
  ];

  for (const step of steps) {
    onProgress?.(step.progress, step.msg);
    await delay(step.delay);
  }

  if (type === "face") {
    return await captureFaceRecognition();
  }
  return await captureFingerprint();
}

/**
 * Verify biometric consistency (re-capture and compare prefix)
 * In production this would be a full biometric match.
 * Here we verify the hash matches (same device = same hash).
 */
export async function verifyBiometric(storedHash, type = "fingerprint") {
  const captured = await captureBiometric(type);
  return captured.hash === storedHash;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
