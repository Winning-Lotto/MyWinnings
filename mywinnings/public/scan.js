"use strict";

// Reads a ticket's barcode with the phone's own barcode detector.
// Camera pictures are checked on the phone and are never saved or sent.

const FORMATS = ["itf", "code_128", "code_39", "codabar", "pdf417", "data_matrix", "qr_code"];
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

async function openScanner() {
  const dialog = $("scanner");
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
    scanMessage("Hold the ticket's barcode inside the picture.");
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
  while (camera === stream) {
    const codes = await detector.detect($("scan-video"));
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
    await new Promise(done => setTimeout(done, 150));
  }
}

$("scan").addEventListener("click", openScanner);
$("scan-close").addEventListener("click", () => $("scanner").close());
$("scanner").addEventListener("close", stopCamera);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && camera) $("scanner").close();
});
