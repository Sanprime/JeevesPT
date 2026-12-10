import { findMarkers, markerAngle } from './hip-markers.js';

const canvas = document.querySelector('canvas');
const message = document.querySelector('#message');
const clear = document.querySelector('#clear');
let revision = 0;

function reset() {
  revision++;
  canvas.width = canvas.height = 0;
  canvas.hidden = clear.hidden = true;
  message.textContent = '';
}

// Both native camera captures and existing photos use the same local analysis.
async function scan(event) {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  reset();
  const current = revision;
  message.textContent = 'Reading photo…';
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    if (current !== revision) return;
    const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const markers = findMarkers(ctx.getImageData(0, 0, canvas.width, canvas.height));
    canvas.hidden = clear.hidden = false;
    if (!markers) {
      message.textContent = 'Couldn’t isolate two markers. Check the lighting, move closer or remove other green objects, then retake.';
      return;
    }
    // Overlay the measured points so the user can verify what was detected.
    ctx.strokeStyle = '#122b48';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(markers[0].x, markers[0].y);
    ctx.lineTo(markers[1].x, markers[1].y);
    ctx.stroke();
    for (const point of markers) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, Math.sqrt(point.size / Math.PI) + 4, 0, 2 * Math.PI);
      ctx.stroke();
    }
    const angle = Math.round(markerAngle(markers));
    const reading = angle === 0 ? 'Markers appear level to the nearest degree.' :
      'The marker on the ' + (angle > 0 ? 'right' : 'left') + ' side of the image appears higher.';
    message.textContent = reading + ' Marker line angle ≈ ' + Math.abs(angle) + '° from horizontal. Check that both circles surround your stickers.';
  } catch {
    if (current === revision) {
      reset();
      message.textContent = 'Couldn’t read that photo. Try a JPEG or PNG.';
    }
  } finally {
    bitmap?.close();
  }
}

for (const input of document.querySelectorAll('input')) input.addEventListener('change', scan);
clear.addEventListener('click', reset);
window.addEventListener('pagehide', reset);
