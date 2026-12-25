"use strict";

// Reads a ticket's barcode with the phone's own barcode detector.
// Camera pictures are checked on the phone and are never saved or sent.

const FORMATS = ["itf", "code_128", "code_39", "codabar", "pdf417", "data_matrix", "qr_code"];
const STRIP = 0.35; // share of the picture's height inside the marked strip
const HINT = "Line up the barcode inside the yellow box, about 6 to 8 inches from the phone.";
let camera = null;

// Assumes a ticket barcode starts with the four-digit game number.
function gameFromBarcode(text) {
  const start = text.trim().match(/^\d{4}/);
  return start && games.find(g => g.number === start[0]);
}

function scanMessage(text) {
  $("scan-message").textContent = text;
}

function stopCamera() {
  camera?.getTracks().forEach(track => track.stop());
  camera = null;
  $("scan-video").srcObject = null;
}

async function createDetector() {
  if (!("BarcodeDetector" in window)) return null;
  const supported = await BarcodeDetector.getSupportedFormats();
  const formats = FORMATS.filter(f => supported.includes(f));
  return formats.length ? new BarcodeDetector({ formats }) : null;
}

// Small barcodes need zoom, sharp focus and light. Each is used only if the phone offers it.
async function setUpCamera(track) {
  const can = track.getCapabilities?.() ?? {};
  const settings = {}; // sent together, because each request replaces the one before
  const set = change => track.applyConstraints({ advanced: [Object.assign(settings, change)] }).catch(console.warn);
  if (can.focusMode?.includes("continuous")) await set({ focusMode: "continuous" });
  const zoom = $("zoom");
  const canZoom = can.zoom?.max > can.zoom?.min;
  $("zoom-field").hidden = !canZoom;
  if (canZoom) {
    zoom.min = can.zoom.min;
    zoom.max = Math.min(can.zoom.max, 5);
    zoom.step = can.zoom.step || 0.1;
    zoom.value = 2; // lets the ticket be held far enough away to focus
    zoom.oninput = () => set({ zoom: Number(zoom.value) });
    await zoom.oninput();
  }
  const light = $("light");
  light.hidden = !can.torch;
  light.setAttribute("aria-pressed", "false");
  light.onclick = async () => {
    const on = light.getAttribute("aria-pressed") !== "true";
    await set({ torch: on });
    light.setAttribute("aria-pressed", String(on));
  };
}

// Copies the marked strip at full detail. The screen shows only the middle of the
// camera's picture, so this first works out which part is visible.
const strip = document.createElement("canvas");
function copyStrip(video) {
  const scale = Math.max(video.clientWidth / video.videoWidth, video.clientHeight / video.videoHeight);
  const width = Math.round(video.clientWidth / scale);
  const height = Math.round(video.clientHeight / scale * STRIP);
  strip.width = width;
  strip.height = height;
  strip.getContext("2d").drawImage(video, (video.videoWidth - width) / 2, (video.videoHeight - height) / 2, width, height, 0, 0, width, height);
  return strip;
}

async function openScanner() {
  const dialog = $("scanner");
  $("zoom-field").hidden = $("light").hidden = true;
  dialog.showModal();
  scanMessage("Starting the camera…");
  try {
    const detector = await createDetector();
    if (!detector) {
      scanMessage("This browser can't read barcodes. Try Chrome on an Android phone, or type the game number instead.");
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    if (!dialog.open) { // closed while waiting for permission
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    camera = stream;
    $("scan-video").srcObject = stream;
    await $("scan-video").play();
    await setUpCamera(stream.getVideoTracks()[0]);
    if (camera !== stream) return; // closed during setup
    scanMessage(HINT);
    await readBarcodes(detector, stream);
  } catch (error) {
    if (!dialog.open) return;
    console.error(error);
    stopCamera();
    scanMessage(error.name === "NotAllowedError"
      ? "Camera access is blocked. Allow the camera for this site in your browser's settings, then try again."
      : "The camera couldn't be started. Close other apps that use it, then try again.");
  }
}

async function readBarcodes(detector, stream) {
  let previous = "";
  let stripOnly = false;
  const started = Date.now();
  let helped = false;
  while (camera === stream) {
    // Takes turns: the strip is quick, the whole picture finds codes held elsewhere.
    stripOnly = !stripOnly;
    const codes = await detector.detect(stripOnly ? copyStrip($("scan-video")) : $("scan-video"));
    if (camera !== stream) return;
    const texts = codes.map(c => c.rawValue).filter(Boolean);
    const text = texts.find(gameFromBarcode) ?? texts[0];
    // Barcodes can be misread, so the same reading is needed twice in a row.
    if (text && text === previous) {
      const game = gameFromBarcode(text);
      if (game) {
        scanned = game.number;
        $("scanner").close();
        location.hash = "#/game/" + encodeURIComponent(game.number);
        return;
      }
      scanMessage(`Read “${text.slice(0, 40)}”, which doesn't start with a listed game number. Try another barcode on the ticket, or type the game number.`);
    }
    if (text) previous = text;
    else if (!helped && Date.now() - started > 8000) {
      helped = true;
      scanMessage("Still looking. Move the ticket slowly back until the lines look sharp, and add light. You can also type the game number.");
    }
    await new Promise(done => setTimeout(done, 50));
  }
}

$("scan").addEventListener("click", openScanner);
$("scan-close").addEventListener("click", () => $("scanner").close());
$("scanner").addEventListener("close", stopCamera);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && camera) $("scanner").close();
});
