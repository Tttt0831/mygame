(function (root) {
  'use strict';

  const { rect } = root.LastStandRealmArt;
  const { plane } = root.LastStandArena;
  const GROUND = [
    { base: [67, 92, 72], shadow: '#263d36', tip: '#81a078' },
    { base: [76, 106, 70], shadow: '#354d39', tip: '#9eb86c' },
    { base: [91, 101, 64], shadow: '#45492e', tip: '#a7a268' },
    { base: [100, 97, 77], shadow: '#484a43', tip: '#bbb39b' },
    { base: [62, 109, 107], shadow: '#345d54', tip: '#94ad79' }
  ];

  function noise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const hash = (a, b) => {
      const n = Math.imul(a, 374761393) + Math.imul(b, 668265263);
      return ((Math.imul(n ^ n >>> 13, 1274126177) >>> 16) & 65535) / 65535;
    };
    const tx = x - ix, ty = y - iy;
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = hash(ix, iy) * (1 - sx) + hash(ix + 1, iy) * sx;
    const b = hash(ix, iy + 1) * (1 - sx) + hash(ix + 1, iy + 1) * sx;
    return a * (1 - sy) + b * sy;
  }

  function groundStyle(col, row, seed) {
    const field = noise(col / 8 + 3.7, row / 8 + 1.3) * 0.78 + noise(col / 3.2, row / 3.2) * 0.22;
    const wetness = noise(col / 6.1 + 57, row / 6.1 + 33);
    const tone = field * 3;
    const low = Math.floor(tone), high = Math.min(3, low + 1), blend = tone - low;
    const damp = wetness > 0.65 ? Math.min(1, (wetness - 0.65) / 0.19) : 0;
    const biome = damp > 0.53 ? 4 : Math.round(tone);
    const color = GROUND[low].base.map((channel, i) => Math.round(
      (channel * (1 - blend) + GROUND[high].base[i] * blend) * (1 - damp) + GROUND[4].base[i] * damp + (seed % 3) - 1
    ));
    return { biome, fill: 'rgb(' + color.join(',') + ')' };
  }

  // ---- Procedural foliage -------------------------------------------------------------------
  // Each tree/rock is painted pixel by pixel once (lit from the upper left, outlined, dithered)
  // into an offscreen bitmap, then stamped with drawImage. Sway only shifts the canopy bitmap.
  const spriteCache = new Map();
  const hash2 = (x, y, s = 0) => {
    let n = Math.imul(x + s * 131, 374761393) + Math.imul(y - s * 71, 668265263);
    n = Math.imul(n ^ n >>> 13, 1274126177);
    return ((n ^ n >>> 16) >>> 0) / 4294967296;
  };
  const PALETTES = {
    oak: ['#152619', '#24402b', '#335a37', '#467543', '#64924f', '#93b765'],
    deep: ['#122119', '#1d3828', '#294d36', '#386343', '#4c7b4c', '#76a05a'],
    autumn: ['#2a1b12', '#5a3420', '#86502a', '#b4733a', '#d49a4a', '#f0c66a'],
    pine: ['#0f1e19', '#1a3328', '#244634', '#305a40', '#41714d', '#5f8f5c'],
    bush: ['#14241a', '#213b29', '#2f5235', '#3f6a40', '#5a8a4b', '#86ad5f'],
    rock: ['#1d2122', '#3a4140', '#535b57', '#6d756d', '#8f968a', '#b4b8a6'],
    moss: ['#1d2122', '#3a4140', '#4f5c52', '#61705d', '#7e8c6e', '#a6b38a']
  };

  function bitmap(key, width, height, paint) {
    let entry = spriteCache.get(key);
    if (entry) return entry;
    const canvas = root.LastStandRealmArt.surface ? root.LastStandRealmArt.surface(width, height) : null;
    if (!canvas) return null;
    const g = canvas.getContext('2d');
    const image = g.createImageData(width, height);
    paint(image.data, width, height);
    g.putImageData(image, 0, 0);
    entry = { canvas, width, height };
    spriteCache.set(key, entry);
    return entry;
  }

  function hex(color) { return [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)); }

  // Paint a union of circular blobs with soft directional light, a dark outline and leafy dither.
  function blobPainter(blobs, palette, { seed = 0, texture = 0.22, squash = 1, rim = true } = {}) {
    const colors = palette.map(hex);
    return (px, w, h) => {
      const inside = new Uint8Array(w * h), level = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let best = -1, light = 0;
        for (const [bx, by, r, lift = 0] of blobs) {
          const dx = (x + 0.5 - bx) / r, dy = (y + 0.5 - by) / (r * squash);
          const d = dx * dx + dy * dy;
          if (d > 1) continue;
          const depth = 1 - d;
          if (depth > best) {
            best = depth;
            light = -dx * 0.55 - dy * 0.75 + lift + depth * 0.35;
          }
        }
        if (best < 0) continue;
        const i = y * w + x;
        inside[i] = 1;
        const grain = (hash2(x >> 1, y >> 1, seed) - 0.5) * texture * 2 + (hash2(x, y, seed + 9) - 0.5) * texture;
        level[i] = light + grain;
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!inside[i]) continue;
        const edge = !inside[i - 1] || !inside[i + 1] || !inside[i - w] || !inside[i + w] || x === 0 || y === 0 || x === w - 1 || y === h - 1;
        let shade;
        if (edge) shade = 0;
        else {
          const v = level[i];
          shade = v < -0.55 ? 1 : v < -0.12 ? 2 : v < 0.28 ? 3 : v < 0.62 ? 4 : 5;
          // a crisp highlight rim on the lit side
          if (rim && shade >= 3 && (!inside[i - w - 1] || !inside[i - w])) shade = Math.min(5, shade + 1);
        }
        const [r, g, b] = colors[shade];
        px[i * 4] = r; px[i * 4 + 1] = g; px[i * 4 + 2] = b; px[i * 4 + 3] = 255;
      }
    };
  }

  function trunkPainter(width, colors, roots = true) {
    const [outline, dark, mid, light] = colors.map(hex);
    return (px, w, h) => {
      const set = (x, y, col) => {
        if (x < 0 || y < 0 || x >= w || y >= h) return;
        const i = (y * w + x) * 4;
        px[i] = col[0]; px[i + 1] = col[1]; px[i + 2] = col[2]; px[i + 3] = 255;
      };
      const cx = Math.floor(w / 2);
      for (let y = 0; y < h; y++) {
        const flare = roots && y > h - 5 ? (y - (h - 5)) : 0;
        const half = Math.floor(width / 2) + flare;
        for (let x = cx - half; x <= cx + half; x++) {
          const edge = x === cx - half || x === cx + half || y === 0 || y === h - 1;
          const t = (x - (cx - half)) / Math.max(1, half * 2);
          set(x, y, edge ? outline : t < 0.3 ? light : t < 0.65 ? mid : dark);
        }
      }
      for (let y = 3; y < h - 4; y += 5) set(cx + (y % 3) - 1, y, dark);
    };
  }

  function treeSpecies(seed, small) {
    if (small) return seed % 5 === 0 ? 'sapling' : 'bush';
    const roll = seed % 10;
    return roll < 3 ? 'pine' : roll === 9 ? 'autumn' : roll % 2 ? 'oak' : 'deep';
  }

  function canopyBlobs(species, variant) {
    const v = variant;
    if (species === 'bush') return { w: 30, h: 20, blobs: [[9, 12, 8], [17, 9, 9, 0.1], [23, 13, 7], [14, 14, 8]] };
    if (species === 'sapling') return { w: 22, h: 24, blobs: [[11, 9, 8, 0.1], [7, 14, 6], [15, 15, 6]] };
    const wide = v % 2;
    return { w: 52, h: 46, blobs: [
      [26, 15 + v % 3, 13, 0.15], [15, 22, 11 + wide], [37, 21, 11 + (1 - wide)], [12 + v, 32, 10], [40 - v, 32, 10],
      [26, 30, 14], [20, 38, 9], [33, 38, 9]
    ] };
  }

  function pineBitmap(variant, palette) {
    const tiers = [[24, 11, 7], [24, 19, 11], [24, 28, 14], [24, 38, 17]];
    const blobs = [];
    for (const [cx, cy, r] of tiers) for (let k = -r; k <= r; k += 3) blobs.push([cx + k, cy + Math.abs(k) * 0.45 - 2, 4.5]);
    return bitmap('pine|' + variant, 48, 50, blobPainter(blobs, palette, { seed: 40 + variant, texture: 0.18 }));
  }

  function stamp(c, entry, x, y) {
    if (entry) c.drawImage(entry.canvas, Math.round(x), Math.round(y));
  }

  function tree(c, p, seed, small = false, clock = 0) {
    seed = Math.abs(Math.floor(seed)) || 0;
    const species = treeSpecies(seed, small);
    const variant = seed % 3;
    const sway = Math.round(Math.sin(clock * 1.3 + seed * 0.7) * (small ? 0.6 : 1.4));
    const smoothing = c.imageSmoothingEnabled;
    c.imageSmoothingEnabled = false;
    // ground shadow
    rect(c, p.x - (small ? 11 : 20), p.y - 2, small ? 22 : 40, 4, '#0a14114d');
    rect(c, p.x - (small ? 8 : 15), p.y - 3, small ? 16 : 30, 6, '#0a141140');
    if (species === 'pine') {
      stamp(c, bitmap('trunk|pine', 7, 12, trunkPainter(4, ['#1f150f', '#3b2a1e', '#5a4130', '#7a5a3f'])), p.x - 3, p.y - 11);
      stamp(c, pineBitmap(variant, PALETTES.pine), p.x - 24 + sway, p.y - 58);
    } else if (species === 'bush' || species === 'sapling') {
      const { w, h, blobs } = canopyBlobs(species, variant);
      if (species === 'sapling') stamp(c, bitmap('trunk|sapling', 5, 10, trunkPainter(2, ['#1f150f', '#3b2a1e', '#5a4130', '#7a5a3f'], false)), p.x - 2, p.y - 9);
      const palette = seed % 4 === 0 ? PALETTES.deep : PALETTES.bush;
      stamp(c, bitmap(species + '|' + variant + '|' + (seed % 4 === 0), w, h, blobPainter(blobs, palette, { seed: variant + 3 })),
        p.x - w / 2 + sway, p.y - h - (species === 'sapling' ? 6 : 1));
      if (seed % 7 === 0) { // a few berries or blossoms
        rect(c, p.x - 6 + sway, p.y - 13, 2, 2, '#d77a6b'); rect(c, p.x + 4 + sway, p.y - 9, 2, 2, '#e6b86d');
      }
    } else {
      const { w, h, blobs } = canopyBlobs(species, variant);
      stamp(c, bitmap('trunk|oak', 11, 24, trunkPainter(6, ['#1f150f', '#3e2b1f', '#5f4331', '#86613f'])), p.x - 5, p.y - 22);
      stamp(c, bitmap(species + '|' + variant, w, h, blobPainter(blobs, PALETTES[species], { seed: variant * 7 + 1 })),
        p.x - w / 2 + sway, p.y - h - 16);
    }
    c.imageSmoothingEnabled = smoothing;
  }

  function wetSurface(c, at, seed, clock) {
    const lines = 2 + Number(seed % 3 === 0);
    for (let i = 0; i < lines; i++) {
      const offset = Math.imul(seed + i * 71, 668265263) >>> 16;
      const drift = (clock * (1.1 + i * 0.35) + offset * 0.37) % 8;
      const x = at.x - 15 + offset % 14 + Math.floor(drift / 2);
      const y = at.y - 11 + i * 8 + (offset >>> 4) % 8;
      const width = 7 + (offset >>> 8) % 12;
      rect(c, x - 2, y + 2, width + 3, 2, '#243e4b55');
      rect(c, x, y, width, 2, '#86b1a565');
      if (drift < 4) rect(c, x + 2, y, Math.round(width * 0.55), 1, '#c1ddd38c');
    }
  }

  function waterSplash(c, at, elapsed, strength, angle) {
    const fade = Math.max(0, 1 - elapsed / 0.54);
    const radius = (5 + elapsed * 29) * strength;
    const rx = Math.round(radius), ry = Math.max(2, Math.round(radius * 0.37));
    const edge = Math.round(rx * 0.65);
    const alpha = c.globalAlpha;
    c.globalAlpha = alpha * fade;
    rect(c, at.x - edge, at.y - ry, edge * 2, 1, '#a4d1cb');
    rect(c, at.x - edge, at.y + ry, edge * 2, 1, '#b5e3dc');
    for (const side of [-1, 1]) {
      const shoulder = at.x + side * (rx + edge) / 2;
      const width = rx - edge;
      rect(c, shoulder - width / 2, at.y - ry + 1, width, 1, '#82b9b2');
      rect(c, shoulder - width / 2, at.y + ry - 1, width, 1, '#82b9b2');
      rect(c, at.x + side * rx, at.y - ry + 2, 1, ry * 2 - 3, '#82b9b2');
    }
    const t = elapsed / 0.36;
    if (t < 1) for (let i = 0; i < 5; i++) {
      const spread = angle + Math.PI + (i - 2) * 0.84;
      const distance = (4 + (10 + i % 3 * 5) * t) * strength;
      const lift = (2 + 4 * t * (1 - t) * (8 + i % 3 * 3)) * strength;
      const x = at.x + Math.cos(spread) * distance;
      const y = at.y + Math.sin(spread) * distance * 0.55 - lift;
      const size = i % 2 ? 2 : 3;
      rect(c, x, y, size, size, i % 2 ? '#a4d5d5' : '#d7f4e8');
    }
    c.globalAlpha = alpha;
  }

  function groundTile(c, p, at, seed, path, defended, style, clock = 0) {
    const biome = style?.biome ?? 1;
    const colors = GROUND[biome];
    plane(c, p.x - 20, p.y - 20, 40, 40, 0, style?.fill || 'rgb(' + colors.base.join(',') + ')');
    if (path) {
      groundPath(c, p, at, seed, path, defended);
      return;
    }
    if (defended) plane(c, p.x - 20, p.y - 20, 40, 40, 0, '#dab16b19');
    if (biome === 4) wetSurface(c, at, seed, clock);
    const x = at.x - 10 + seed * 11 % 18, y = at.y - 7 + seed * 17 % 15;
    const tufts = biome === 3 ? 1 : biome === 4 ? Number(seed % 3 === 0) : 2 + Number(seed % 4 === 0);
    for (let i = 0; i < tufts; i++) {
      const gx = at.x - 13 + (seed * 9 + i * 17) % 25;
      const gy = at.y - 10 + (seed * 5 + i * 13) % 20;
      rect(c, gx - 2, gy + 2, 6, 2, colors.shadow + '70');
      rect(c, gx, gy, 2, i === 0 ? 4 : 3, colors.tip);
      rect(c, gx + 2, gy + 1, 2, 2, colors.tip);
    }
    if (biome === 1 && seed % 4 === 0) {
      rect(c, x, y, 4, 2, '#dbc583');
      rect(c, x + 6, y + 3, 3, 2, '#b99ab0');
      rect(c, x + 2, y - 1, 1, 2, '#f1d9a2');
    } else if (biome === 2 && seed % 3 === 0) {
      if (seed % 7 < 2) rect(c, x - 5, y + 1, 15, 6, '#685f455c');
      rect(c, x - 3, y, 6, 2, '#986b48');
      rect(c, x, y - 2, 6, 2, '#bd945e');
      rect(c, x + 6, y + 4, 5, 2, '#876447');
    } else if (biome === 3) {
      const width = 8 + seed % 7;
      rect(c, x - 6, y, width + 4, 4, '#525650');
      rect(c, x - 4, y - 2, width, 3, '#989688');
      rect(c, x - 1, y - 3, width - 5, 2, '#b7af95');
      rect(c, x + 6, y + 5, 4, 2, '#bbb19a');
    } else if (biome === 4 && seed % 7 === 0) {
      rect(c, x - 4, y + 3, 10, 3, '#30554e');
      rect(c, x, y - 5, 2, 10, '#698c71');
      rect(c, x + 3, y - 2, 2, 7, '#a1b181');
    } else if (biome === 0 && seed % 6 === 0) {
      rect(c, x, y - 4, 2, 6, '#ab9c7e');
      rect(c, x - 2, y - 5, 7, 2, '#a67158');
    }
  }

  function groundPath(c, p, at, seed, path, defended) {
    const earth = defended ? '#8b7857' : '#7d6c51';
    if (path & 1) {
      plane(c, p.x - 15, p.y - 20, 30, 40, 0, '#68624a');
      plane(c, p.x - 12, p.y - 20, 24, 40, 0, earth);
    }
    if (path & 2) {
      plane(c, p.x - 20, p.y - 15, 40, 30, 0, '#68624a');
      plane(c, p.x - 20, p.y - 12, 40, 24, 0, earth);
    }
    const x = at.x - 8 + seed % 10;
    rect(c, x, at.y - 5, 7, 2, '#bca17b77');
    rect(c, at.x + 2, at.y + 4, 6, 2, '#a088646f');
    rect(c, at.x - 4, at.y + 1, 4, 2, '#5c5846');
    if (defended || seed % 5 === 0) {
      rect(c, x + 7, at.y + 2, 5, 3, '#a8a182');
      rect(c, x + 8, at.y + 2, 3, 1, '#c2b599');
    }
  }

  function stone(c, p, seed = 0) {
    seed = Math.abs(Math.floor(seed)) || 0;
    const variant = seed % 3;
    const mossy = variant === 1;
    const shapes = [
      [[12, 14, 10], [21, 12, 8, 0.15], [27, 16, 6]],
      [[10, 14, 8], [18, 11, 9, 0.2], [25, 15, 6], [16, 16, 8]],
      [[14, 12, 11, 0.1], [24, 16, 6], [7, 16, 5]]
    ][variant];
    rect(c, p.x - 15, p.y - 3, 30, 5, '#0a141150');
    const smoothing = c.imageSmoothingEnabled;
    c.imageSmoothingEnabled = false;
    stamp(c, bitmap('rock|' + variant, 34, 22, blobPainter(shapes, mossy ? PALETTES.moss : PALETTES.rock,
      { seed: 90 + variant, texture: 0.16, squash: 0.82 })), p.x - 17, p.y - 21);
    c.imageSmoothingEnabled = smoothing;
    if (mossy) { rect(c, p.x - 6, p.y - 17, 5, 2, '#7d9a5c'); rect(c, p.x + 2, p.y - 19, 3, 1, '#9ab26c'); }
  }

  Object.assign(root.LastStandRealmArt, { tree, groundTile, groundStyle, waterSplash, stone });
})(globalThis);
