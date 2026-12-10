// Find compact bright-green regions in a downsampled RGBA image.
export function findMarkers({ width, height, data }) {
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < mask.length; i++) {
    const [r, g, b] = data.subarray(i * 4, i * 4 + 3);
    mask[i] = g > 85 && g > r * 1.45 && g > b * 1.45;
  }

  // Flood-fill each region once, collecting its centroid and bounding box.
  const markers = [];
  const queue = new Int32Array(mask.length);
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start]) continue;
    let count = 0, end = 0, sumX = 0, sumY = 0;
    let minX = width, maxX = 0, minY = height, maxY = 0;
    function enqueue(pixel) {
      if (!mask[pixel]) return;
      mask[pixel] = 0;
      queue[end++] = pixel;
    }
    enqueue(start);
    while (count < end) {
      const pixel = queue[count++];
      const x = pixel % width, y = Math.floor(pixel / width);
      sumX += x;
      sumY += y;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      if (x > 0) enqueue(pixel - 1);
      if (x + 1 < width) enqueue(pixel + 1);
      enqueue(pixel - width);
      enqueue(pixel + width);
    }
    const w = maxX - minX + 1, h = maxY - minY + 1;
    if (count >= 9 && count < mask.length * .02 && w / h > .5 && w / h < 2 && count / (w * h) > .45) {
      markers.push({ x: sumX / count, y: sumY / count, size: count });
    }
  }
  if (markers.length !== 2) return null;
  const [left, right] = markers.sort((a, b) => a.x - b.x);
  if (right.x - left.x < width * .12 || Math.max(left.size, right.size) > 3 * Math.min(left.size, right.size)) return null;
  return [left, right];
}

// Image y increases down the screen. Positive means image-right is higher.
export function markerAngle([left, right]) {
  return Math.atan2(left.y - right.y, right.x - left.x) * 180 / Math.PI;
}
