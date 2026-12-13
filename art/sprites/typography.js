(function (root) {
  'use strict';

  // Pixel typography: rasterise text at a small size, snap every pixel to fully on/off,
  // then blow it up with nearest-neighbour scaling so headings match the sprite art.
  const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Source Han Sans SC", system-ui, sans-serif';
  const cache = new Map();

  function surface(width, height) {
    if (root.OffscreenCanvas) return new root.OffscreenCanvas(width, height);
    const canvas = root.document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    return canvas;
  }

  // Returns a 1-bit mask of the text as {canvas, width, height} at base resolution.
  function mask(text, size, weight, threshold = 118) {
    const key = 'm|' + text + '|' + size + '|' + weight + '|' + threshold;
    if (cache.has(key)) return cache.get(key);
    const probe = surface(8, 8).getContext('2d');
    probe.font = weight + ' ' + size + 'px ' + FONT;
    const width = Math.max(1, Math.ceil(probe.measureText(text).width) + 4);
    const height = Math.ceil(size * 1.3) + 4;
    const canvas = surface(width, height);
    const c = canvas.getContext('2d', { willReadFrequently: true });
    c.font = weight + ' ' + size + 'px ' + FONT;
    c.textBaseline = 'middle';
    c.fillStyle = '#fff';
    c.fillText(text, 2, height / 2);
    let data = null;
    try { data = c.getImageData(0, 0, width, height); } catch (_) { data = null; }
    if (data) {
      const px = data.data;
      for (let i = 3; i < px.length; i += 4) {
        const on = px[i] > threshold;
        px[i - 3] = px[i - 2] = px[i - 1] = 255;
        px[i] = on ? 255 : 0;
      }
      c.putImageData(data, 0, 0);
    }
    const result = { canvas, width, height };
    cache.set(key, result);
    return result;
  }

  // Build a styled heading: outline, drop shadow, vertical colour ramp and a highlight row.
  function heading(text, options = {}) {
    const { size = 24, weight = 900, ramp = ['#fff1c9', '#f0c77d', '#c8873f'], outline = '#1a120d', shadow = '#00000088',
      glow = null, threshold = 118 } = options;
    const key = 'h|' + text + '|' + size + '|' + weight + '|' + threshold + '|' + ramp.join() + '|' + outline + '|' + shadow + '|' + glow;
    if (cache.has(key)) return cache.get(key);
    const base = mask(text, size, weight, threshold);
    const pad = glow ? 4 : 2;
    const width = base.width + pad * 2 + 1, height = base.height + pad * 2 + 2;
    const canvas = surface(width, height);
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    const tints = new Map();
    const stamp = (dx, dy, color) => {
      let tint = tints.get(color);
      if (!tint) {
        tint = surface(base.width, base.height);
        const t = tint.getContext('2d');
        t.fillStyle = color; t.fillRect(0, 0, base.width, base.height);
        t.globalCompositeOperation = 'destination-in';
        t.drawImage(base.canvas, 0, 0);
        tints.set(color, tint);
      }
      c.drawImage(tint, pad + dx, pad + dy);
    };
    if (glow) for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, 2], [-2, 2], [2, -2]]) stamp(dx, dy, glow);
    if (shadow) { stamp(1, 2, shadow); stamp(2, 2, shadow); stamp(0, 2, shadow); }
    if (outline) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) stamp(dx, dy, outline);
    // colour ramp, banded like a pixel palette rather than a smooth gradient
    // Paint the banded ramp first, then keep it only where the glyph mask is set.
    // (A per-band 'source-in' would wipe every earlier band outside its own rectangle.)
    const fill = surface(base.width, base.height), f = fill.getContext('2d');
    const band = Math.max(1, Math.round(base.height / (ramp.length * 2.2)));
    const top = Math.round(base.height * 0.22);
    for (let y = 0; y < base.height; y += band) {
      const t = Math.max(0, Math.min(1, (y - top) / (base.height * 0.56)));
      f.fillStyle = ramp[Math.min(ramp.length - 1, Math.floor(t * ramp.length))];
      f.fillRect(0, y, base.width, band);
    }
    f.globalCompositeOperation = 'destination-in';
    f.drawImage(base.canvas, 0, 0);
    c.drawImage(fill, pad, pad);
    const result = { canvas, width, height, pad };
    cache.set(key, result);
    return result;
  }

  // Draw a pixel heading. `scale` multiplies the base pixel grid; align is left|center|right; y is the vertical middle.
  function pixelText(c, text, x, y, options = {}) {
    const { scale = 2, align = 'left' } = options;
    const art = heading(text, options);
    const w = art.width * scale, h = art.height * scale;
    const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x - art.pad * scale;
    const smoothing = c.imageSmoothingEnabled;
    c.imageSmoothingEnabled = false;
    c.drawImage(art.canvas, Math.round(left), Math.round(y - h / 2), w, h);
    c.imageSmoothingEnabled = smoothing;
    return { width: w, height: h, left };
  }

  function measurePixelText(text, options = {}) {
    const art = heading(text, options);
    return (art.width - art.pad * 2) * (options.scale || 2);
  }

  root.LastStandRealmArt = Object.assign(root.LastStandRealmArt || {}, { pixelText, measurePixelText, surface });
})(globalThis);
