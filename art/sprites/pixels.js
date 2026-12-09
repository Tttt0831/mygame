(function (root) {
  'use strict';

  const { ellipse } = root.LastStandArena;

  function rect(c, x, y, w, h, color) { c.fillStyle = color; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }

  function canvas(w, h) {
    w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h));
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    if (typeof document === 'undefined') return null;
    const element = document.createElement('canvas');
    element.width = w; element.height = h;
    return element;
  }

  const hash = (x, y) => {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };

  // Turns flat-filled pixel art into finished sprites: a dark exterior outline,
  // a light rim on the top and left of every colour region, a shaded lower edge,
  // and sparse grain on broad flat surfaces. Light comes from the upper left.
  function polishImage(image, { outline = '#15131b', light = 0.13, shade = 0.16, grain = 0.045, soften = false } = {}) {
    const { width: w, height: h, data } = image;
    const source = new Uint8ClampedArray(data);
    const alpha = i => source[i * 4 + 3];
    const solid = i => alpha(i) > 200;
    const key = i => (source[i * 4] << 16) | (source[i * 4 + 1] << 8) | source[i * 4 + 2];
    const same = (i, j) => solid(j) && key(i) === key(j);
    const lum = i => (source[i * 4] * 0.3 + source[i * 4 + 1] * 0.55 + source[i * 4 + 2] * 0.15) / 255;
    const scale = (i, factor) => {
      for (let k = 0; k < 3; k++) {
        const v = data[i * 4 + k];
        data[i * 4 + k] = factor >= 1 ? v + (255 - v) * (factor - 1) : v * factor;
      }
    };
    const outlineRgb = [parseInt(outline.slice(1, 3), 16), parseInt(outline.slice(3, 5), 16), parseInt(outline.slice(5, 7), 16)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!solid(i)) continue;
      if (lum(i) < 0.13) continue; // existing ink lines stay as drawn
      const up = y > 0 ? i - w : -1, down = y < h - 1 ? i + w : -1;
      const left = x > 0 ? i - 1 : -1, right = x < w - 1 ? i + 1 : -1;
      const up2 = y > 1 ? i - 2 * w : -1, down2 = y < h - 2 ? i + 2 * w : -1;
      const left2 = x > 1 ? i - 2 : -1, right2 = x < w - 2 ? i + 2 : -1;
      const tallBelow = down >= 0 && same(i, down) && down2 >= 0 && same(i, down2);
      const tallAbove = up >= 0 && same(i, up) && up2 >= 0 && same(i, up2);
      const wideRight = right >= 0 && same(i, right) && right2 >= 0 && same(i, right2);
      const wideLeft = left >= 0 && same(i, left) && left2 >= 0 && same(i, left2);
      let factor = 1;
      if ((up < 0 || !same(i, up)) && tallBelow) factor *= 1 + light;
      else if ((left < 0 || !same(i, left)) && wideRight) factor *= 1 + light * 0.55;
      if ((down < 0 || !same(i, down)) && tallAbove) factor *= 1 - shade;
      else if ((right < 0 || !same(i, right)) && wideLeft) factor *= 1 - shade * 0.5;
      if (factor === 1 && grain && tallAbove && tallBelow && wideLeft && wideRight) {
        const n = hash(x, y);
        if (n < 0.12) factor = 1 - grain;
        else if (n > 0.93) factor = 1 + grain;
      }
      if (factor !== 1) scale(i, factor);
    }
    if (soften) { // interior ink between two filled regions becomes a darkened version of its neighbour
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (!solid(i) || lum(i) >= 0.13) continue;
        const around = [i - w, i + w, i - 1, i + 1];
        if (around.some(j => !solid(j))) continue;
        const fill = around.filter(j => lum(j) >= 0.13).sort((a, b) => lum(a) - lum(b))[0];
        if (fill === undefined) continue;
        for (let k = 0; k < 3; k++) data[i * 4 + k] = source[fill * 4 + k] * 0.5 + outlineRgb[k] * 0.3;
      }
    }
    if (outline) {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (alpha(i) > 40) continue;
        const touches = (x > 0 && solid(i - 1)) || (x < w - 1 && solid(i + 1)) ||
          (y > 0 && solid(i - w)) || (y < h - 1 && solid(i + w));
        if (!touches) continue;
        data[i * 4] = outlineRgb[0]; data[i * 4 + 1] = outlineRgb[1]; data[i * 4 + 2] = outlineRgb[2]; data[i * 4 + 3] = 255;
      }
    }
    return image;
  }

  // Renders draw(ctx) once into a padded bitmap, polishes it and caches it.
  // ox/oy is where the drawing's anchor lands inside the bitmap.
  const polishedCache = new Map();
  function polished(c, key, w, h, ox, oy, x, y, draw, options) {
    let entry = polishedCache.get(key);
    if (entry === undefined) {
      entry = null;
      const surface = canvas(w + 2, h + 2);
      if (surface) {
        const ctx = surface.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingEnabled = false;
        ctx.save();
        ctx.translate(ox + 1, oy + 1);
        draw(ctx);
        ctx.restore();
        const image = ctx.getImageData(0, 0, surface.width, surface.height);
        ctx.putImageData(polishImage(image, options), 0, 0);
        entry = { canvas: surface, ox: ox + 1, oy: oy + 1 };
      }
      if (polishedCache.size > 900) polishedCache.clear();
      polishedCache.set(key, entry);
    }
    if (!entry) { // no offscreen support: draw directly
      c.save(); c.translate(Math.round(x), Math.round(y)); draw(c); c.restore();
      return;
    }
    const smoothing = c.imageSmoothingEnabled;
    c.imageSmoothingEnabled = false;
    c.drawImage(entry.canvas, Math.round(x) - entry.ox, Math.round(y) - entry.oy);
    c.imageSmoothingEnabled = smoothing;
  }

  // Grid sprites are rasterised at one pixel per cell, polished once, then scaled.
  const spriteCache = new WeakMap();
  function sprite(c, rows, x, y, unit, colors, flip = false, polish = false) {
    const width = rows[0].length;
    if (!polish) return plainSprite(c, rows, x, y, unit, colors, flip);
    let byColors = spriteCache.get(rows);
    if (!byColors) { byColors = new Map(); spriteCache.set(rows, byColors); }
    const colorKey = Object.keys(colors).map(k => k + colors[k]).join() + (polish ? '+' : '-');
    let bitmap = byColors.get(colorKey);
    if (bitmap === undefined) {
      bitmap = null;
      const pad = polish ? 1 : 0;
      const surface = canvas(width + pad * 2, rows.length + pad * 2);
      if (surface) {
        const ctx = surface.getContext('2d', { willReadFrequently: true });
        for (let row = 0; row < rows.length; row++) for (let i = 0; i < width; i++) {
          const color = colors[rows[row][i]];
          if (color) rect(ctx, i + pad, row + pad, 1, 1, color);
        }
        if (polish) {
          const image = ctx.getImageData(0, 0, surface.width, surface.height);
          ctx.putImageData(polishImage(image, { outline: '', light: 0.12, shade: 0.14, grain: 0, soften: true }), 0, 0);
        }
        bitmap = { canvas: surface, pad };
      }
      byColors.set(colorKey, bitmap);
    }
    if (bitmap) {
      const smoothing = c.imageSmoothingEnabled;
      c.imageSmoothingEnabled = false;
      const left = Math.round(x - bitmap.pad * unit), top = Math.round(y - bitmap.pad * unit);
      const w = Math.round((width + bitmap.pad * 2) * unit), h = Math.round((rows.length + bitmap.pad * 2) * unit);
      if (flip) {
        c.save(); c.translate(left + w, top); c.scale(-1, 1);
        c.drawImage(bitmap.canvas, 0, 0, w, h);
        c.restore();
      } else c.drawImage(bitmap.canvas, left, top, w, h);
      c.imageSmoothingEnabled = smoothing;
      return;
    }
    plainSprite(c, rows, x, y, unit, colors, flip);
  }

  function plainSprite(c, rows, x, y, unit, colors, flip) {
    const width = rows[0].length;
    for (let row = 0; row < rows.length; row++) {
      const top = Math.round(y + row * unit);
      const height = Math.round(y + (row + 1) * unit) - top;
      let i = 0;
      while (i < width) {
        const symbol = rows[row][i];
        let end = i + 1;
        while (end < width && rows[row][end] === symbol) end++;
        if (colors[symbol]) {
          const left = Math.round(x + (flip ? width - end : i) * unit);
          const right = Math.round(x + (flip ? width - i : end) * unit);
          rect(c, left, top, right - left, height, colors[symbol]);
        }
        i = end;
      }
    }
  }

  function shadow(c, p, w, h) {
    rect(c, p.x - w / 2 + 3, p.y - h / 2, w - 6, h, '#0c1b1c63');
    rect(c, p.x - w / 2, p.y - h / 2 + 2, w, h - 4, '#0c1b1c63');
  }

  root.LastStandRealmArt = { rect, sprite, shadow, ellipse, polished, polishImage, pixelCanvas: canvas };
})(globalThis);
