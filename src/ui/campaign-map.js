(function (root) {
  'use strict';

  // The campaign map (2026-12-13): a hand-drawn-looking world shown before each story chapter, in the
  // spirit of a Kingdom Rush world map. A marching road links the ten chapters; finished ones fly a gold
  // flag, the current one a red flag, and the lands ahead lie under fog. A scroll on the right tells the
  // picked chapter's story, what it opens, what it brings and what it asks.
  const art = root.LastStandRealmArt;
  const { STORY_STAGES, STORY_CHAPTERS } = root.LongNightRules;
  const MAP_W = 660, MAP_H = 600, LOW = 2;
  const LW = MAP_W / LOW, LH = MAP_H / LOW;
  // chapter → flag position on the screen (index 0 unused); the road winds from the south-west to the north-east
  const NODES = [null, [92, 500], [214, 452], [146, 354], [266, 290], [398, 364], [520, 456], [590, 330], [466, 228], [334, 152], [548, 100]];
  // ground, light and dark shade of each chapter's land
  const BIOMES = [null,
    ['#3d5a30', '#4b6b39', '#2f4826'], ['#6b3b2f', '#7c4a37', '#552d25'], ['#56634b', '#667559', '#46513d'],
    ['#4b3a49', '#5a4757', '#3b2d3a'], ['#6a7340', '#7b844c', '#576034'], ['#5f5b56', '#6f6a64', '#4c4844'],
    ['#56616f', '#66727f', '#46505c'], ['#47552f', '#55653a', '#3a4626'], ['#7b6241', '#8c7250', '#654f33'],
    ['#3a3552', '#48416a', '#2d2942']];
  const DECOR = [null, ['tree', 'tree', 'tree'], ['hill', 'rock', 'hill'], ['ruin', 'tree', 'ruin'], ['rock', 'crystal'],
    ['tree', 'hill'], ['rock', 'ash', 'ash'], ['mountain', 'mountain', 'rock'], ['pool', 'tree', 'pool'], ['mountain', 'rock'],
    ['mountain', 'crystal']];
  const INK = '#3a2614', FADED = '#7a5a36';
  const FONT = 'system-ui, Microsoft YaHei, sans-serif';

  function hash(x, y, seed = 0) {
    let h = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function smooth(x, y, size, seed) {
    const gx = Math.floor(x / size), gy = Math.floor(y / size);
    const fx = x / size - gx, fy = y / size - gy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(gx, gy, seed), b = hash(gx + 1, gy, seed), c = hash(gx, gy + 1, seed), d = hash(gx + 1, gy + 1, seed);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  }

  const rgb = hex => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

  // the road: a Catmull-Rom curve through the flags, sampled into short steps (screen coordinates)
  let roadCache = null;
  function road() {
    if (roadCache) return roadCache;
    const points = [];
    for (let chapter = 1; chapter < STORY_CHAPTERS; chapter++) {
      const p0 = NODES[Math.max(1, chapter - 1)], p1 = NODES[chapter], p2 = NODES[chapter + 1], p3 = NODES[Math.min(STORY_CHAPTERS, chapter + 2)];
      for (let step = 0; step < 40; step++) {
        const t = step / 40, t2 = t * t, t3 = t2 * t;
        const at = i => 0.5 * (2 * p1[i] + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3);
        points.push({ x: at(0), y: at(1), segment: chapter });
      }
    }
    const last = NODES[STORY_CHAPTERS];
    points.push({ x: last[0], y: last[1], segment: STORY_CHAPTERS });
    return (roadCache = points);
  }

  // which chapter's land a low-res pixel belongs to (jittered so the borders wander), and how close the runner-up is
  function region(x, y) {
    const jx = (smooth(x, y, 14, 7) - 0.5) * 26, jy = (smooth(x, y, 14, 9) - 0.5) * 26;
    let best = 1, near = Infinity, second = Infinity;
    for (let chapter = 1; chapter <= STORY_CHAPTERS; chapter++) {
      const d = Math.hypot(x * LOW + jx - NODES[chapter][0], y * LOW + jy - NODES[chapter][1]);
      if (d < near) { second = near; near = d; best = chapter; } else if (d < second) second = d;
    }
    return { chapter: best, edge: second - near };
  }

  function seaAt(x, y) {
    const edge = Math.min(x, y, LW - 1 - x, LH - 1 - y);
    return edge + (smooth(x, y, 18, 3) - 0.5) * 22 + (smooth(x, y, 6, 5) - 0.5) * 5 < 9;
  }

  const sprites = {
    tree(c, x, y) {
      rect(c, x, y + 3, 1, 2, '#3a2a1a');
      rect(c, x, y, 1, 1, '#2b4424'); rect(c, x - 1, y + 1, 3, 1, '#2b4424'); rect(c, x - 2, y + 2, 5, 1, '#2b4424');
      rect(c, x - 1, y + 1, 1, 1, '#4f7a3c'); rect(c, x - 2, y + 2, 2, 1, '#4f7a3c');
    },
    mountain(c, x, y) {
      for (let i = 0; i < 6; i++) { rect(c, x - i, y + i, i + 1, 1, '#66717f'); rect(c, x + 1, y + i, i, 1, '#3e4652'); }
      rect(c, x, y, 1, 2, '#dfe4ec'); rect(c, x - 1, y + 1, 1, 1, '#dfe4ec');
    },
    hill(c, x, y) {
      rect(c, x - 1, y, 3, 1, '#4a2820'); rect(c, x - 2, y + 1, 5, 1, '#4a2820'); rect(c, x - 3, y + 2, 7, 1, '#4a2820');
      rect(c, x - 1, y, 2, 1, '#86503c'); rect(c, x - 2, y + 1, 2, 1, '#86503c');
    },
    rock(c, x, y) { rect(c, x, y, 2, 2, '#3b3936'); rect(c, x, y, 1, 1, '#8a857c'); },
    pool(c, x, y) { rect(c, x - 2, y, 5, 2, '#2c4850'); rect(c, x - 1, y, 2, 1, '#6a9aa0'); },
    ruin(c, x, y) { rect(c, x - 2, y, 5, 1, '#b4ae98'); rect(c, x - 2, y + 1, 1, 3, '#a09a86'); rect(c, x + 2, y + 1, 1, 3, '#a09a86'); },
    ash(c, x, y) { rect(c, x, y, 2, 1, '#3a3734'); rect(c, x + 2, y + 1, 1, 1, '#3a3734'); rect(c, x + 1, y, 1, 1, '#8a3a2a'); },
    crystal(c, x, y) { rect(c, x, y, 1, 3, '#9b84d6'); rect(c, x + 1, y + 1, 1, 2, '#6a55a0'); rect(c, x - 1, y + 2, 1, 1, '#6a55a0'); }
  };

  function rect(c, x, y, w, h, color) { c.fillStyle = color; c.fillRect(x, y, w, h); }

  // the land, painted once per amount of progress at half resolution
  const terrainCache = new Map();
  function terrain(progress) {
    if (terrainCache.has(progress)) return terrainCache.get(progress);
    const canvas = art.surface(LW, LH), c = canvas.getContext('2d', { willReadFrequently: true });
    const image = c.createImageData(LW, LH), px = image.data;
    const owner = new Uint8Array(LW * LH);
    const sea = [rgb('#1c3245'), rgb('#24405a'), rgb('#3d6680')];
    const palettes = BIOMES.map(list => list && list.map(rgb));
    for (let y = 0; y < LH; y++) for (let x = 0; x < LW; x++) {
      const i = y * LW + x;
      let color;
      if (seaAt(x, y)) {
        owner[i] = 0;
        const shore = !seaAt(x + 1, y) || !seaAt(x - 1, y) || !seaAt(x, y + 1) || !seaAt(x, y - 1);
        color = shore ? sea[2] : (x * 3 + y * 7) % 23 === 0 || hash(x, y, 4) < 0.03 ? sea[1] : sea[0];
      } else {
        const { chapter, edge } = region(x, y);
        owner[i] = chapter;
        const shade = palettes[chapter], grain = hash(x, y, 1) + (smooth(x, y, 5, 2) - 0.5) * 0.6;
        color = edge < 2.2 ? shade[2] : grain > 0.82 ? shade[1] : grain < 0.12 ? shade[2] : shade[0];
      }
      px[i * 4] = color[0]; px[i * 4 + 1] = color[1]; px[i * 4 + 2] = color[2]; px[i * 4 + 3] = 255;
    }
    c.putImageData(image, 0, 0);
    // scatter the landmarks of each land, clear of the road and the flags
    const path = road();
    const clear = (x, y) => !path.some(p => Math.abs(p.x / LOW - x) < 6 && Math.abs(p.y / LOW - y) < 6) &&
      !NODES.some(n => n && Math.hypot(n[0] / LOW - x, n[1] / LOW - y) < 14);
    for (let k = 0; k < 900; k++) {
      const x = Math.floor(hash(k, 11, 6) * (LW - 8)) + 4, y = Math.floor(hash(k, 13, 8) * (LH - 10)) + 3;
      const chapter = owner[y * LW + x];
      if (!chapter || owner[(y + 5) * LW + x] !== chapter || !clear(x, y)) continue;
      const list = DECOR[chapter];
      sprites[list[k % list.length]](c, x, y);
    }
    // fog over the lands not reached yet
    const lit = c.getImageData(0, 0, LW, LH), data = lit.data, fog = rgb('#0d1018');
    for (let i = 0; i < LW * LH; i++) {
      const chapter = owner[i];
      if (chapter <= progress) continue;
      const x = i % LW, y = Math.floor(i / LW);
      const amount = chapter === 0 ? 0.45 : 0.62 + (smooth(x, y, 9, 12) - 0.5) * 0.2;
      for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(data[i * 4 + k] * (1 - amount) + fog[k] * amount);
    }
    c.putImageData(lit, 0, 0);
    terrainCache.set(progress, canvas);
    return canvas;
  }

  function text(c, str, x, y, size, color, align = 'left', weight = '600') {
    c.font = weight + ' ' + size + 'px ' + FONT;
    c.textAlign = align; c.textBaseline = 'middle';
    c.fillStyle = color; c.fillText(str, x, y);
  }

  function shadowText(c, str, x, y, size, color, align = 'center') {
    text(c, str, x + 1, y + 1, size, '#0b0d10', align, '700');
    text(c, str, x, y, size, color, align, '700');
  }

  function wrap(c, str, width, size) {
    c.font = '600 ' + size + 'px ' + FONT;
    const lines = [];
    let line = '';
    for (const ch of str) {
      if (c.measureText(line + ch).width > width && line) { lines.push(line); line = ch; } else line += ch;
    }
    if (line) lines.push(line);
    return lines;
  }

  function hovered(game, x, y, w, h) {
    const p = game.pointer;
    return !game.touchMode && p.hover && p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;
  }

  function drawRoad(c, game, progress) {
    const path = road();
    let walked = 0, last = path[0];
    const march = (game.clock * 22) % 13;
    for (const p of path) {
      walked += Math.hypot(p.x - last.x, p.y - last.y);
      last = p;
      const done = p.segment < progress, leading = p.segment === progress - 1;
      const phase = (walked - (leading ? march : 0)) % 13;
      if (phase < 0 || phase >= 2.2) continue;
      const x = Math.round(p.x / 2) * 2, y = Math.round(p.y / 2) * 2;
      const lit = done || leading;
      art.rect(c, x - 3, y - 3, 6, 6, lit ? '#2a1b10' : '#141820');
      art.rect(c, x - 2, y - 2, 4, 4, lit ? '#f2cc84' : '#8d927f');
      if (lit) art.rect(c, x - 2, y - 2, 2, 2, '#fff1c5');
    }
  }

  function drawFlag(c, game, chapter, x, y, state) {
    const u = 2;
    art.rect(c, x - 8, y - 1, 16, 4, '#00000060');
    if (state === 'locked') {
      art.rect(c, x - 6, y - 14, 12, 15, '#1b1d22');
      art.rect(c, x - 5, y - 13, 10, 13, '#5d6068');
      art.rect(c, x - 5, y - 13, 10, 2, '#7a7d86');
      art.rect(c, x - 2, y - 8, 4, 4, '#2a2c33');
      art.rect(c, x - 1, y - 10, 2, 2, '#2a2c33');
      return;
    }
    art.rect(c, x - 1, y - 26, u, 27, '#2a1b10');
    art.rect(c, x - 5, y - 2, 10, 3, '#3a2a1a');
    const current = state === 'current';
    const cloth = current ? ['#e0574a', '#a3342b'] : ['#f2cc84', '#c48f4c'];
    for (let col = 0; col < 7; col++) {
      const wave = current ? Math.round(Math.sin(game.clock * 6 + col * 0.7) * 1.4) : 0;
      art.rect(c, x + 1 + col * 2, y - 25 + wave, 2, 10, cloth[0]);
      art.rect(c, x + 1 + col * 2, y - 17 + wave, 2, 2, cloth[1]);
    }
    if (!current) { art.rect(c, x + 6, y - 22, 3, 3, '#fff1c5'); art.rect(c, x + 7, y - 23, 1, 5, '#fff1c5'); art.rect(c, x + 5, y - 21, 5, 1, '#fff1c5'); }
    if (current) {
      const r = 19 + Math.round(Math.sin(game.clock * 4) * 2);
      for (let k = 0; k < 16; k++) {
        const a = k / 16 * Math.PI * 2 + game.clock * 0.8;
        art.rect(c, Math.round((x + Math.cos(a) * r) / 2) * 2 - 1, Math.round((y - 8 + Math.sin(a) * r * 0.7) / 2) * 2 - 1, 3, 3, '#f2cc84');
      }
      const bob = Math.round(Math.abs(Math.sin(game.clock * 3)) * 4);
      const ay = y - 46 - bob;
      art.rect(c, x - 5, ay, 10, 2, '#2a1b10');
      art.rect(c, x - 4, ay, 8, 2, '#fff1c5'); art.rect(c, x - 3, ay + 2, 6, 2, '#f2cc84'); art.rect(c, x - 1, ay + 4, 2, 2, '#c48f4c');
    }
  }

  function state(game, chapter) { return chapter < game.chapter ? 'done' : chapter === game.chapter ? 'current' : 'locked'; }

  function difficulty(stage) {
    return stage.hp ? `怪物生命 ×${stage.hp} · 伤害 ×${stage.damage} · 夜袭 ×${stage.raidScale}` : '';
  }

  function scroll(game, chapter) {
    const c = game.ctx, stage = STORY_STAGES[chapter], status = state(game, chapter);
    const x = 668, w = 284;
    art.rect(c, x, 8, w, 584, '#24160c');
    art.rect(c, x + 4, 30, w - 8, 540, '#d2bb8c');
    art.rect(c, x + 4, 30, w - 8, 4, '#e3cfa3');
    art.rect(c, x + 4, 566, w - 8, 4, '#a98d5e');
    for (const y of [12, 566]) {
      art.rect(c, x + 2, y, w - 4, 20, '#7a5230');
      art.rect(c, x + 2, y + 2, w - 4, 4, '#9c6c40');
      art.rect(c, x + 2, y + 16, w - 4, 4, '#4f331c');
    }
    for (let k = 0; k < 40; k++) art.rect(c, x + 10 + Math.floor(hash(k, 3) * (w - 24)), 40 + Math.floor(hash(k, 5) * 520), 2, 2, '#c2a877');
    const cx = x + w / 2;
    text(c, '第 ' + chapter + ' 章', cx, 52, 14, FADED, 'center', '700');
    art.pixelText(c, stage.title, cx, 82, { size: 13, scale: 2, align: 'center', weight: 500, threshold: 100,
      ramp: ['#fff1c9', '#f0c77d', '#c8873f'], outline: '#2a1b10', shadow: '#00000055' });
    const tag = status === 'done' ? ['已完成', '#4f7a3c'] : status === 'current' ? ['当前章节', '#a3342b'] : ['尚未抵达', '#6a6a72'];
    c.font = '700 12px ' + FONT;
    const tw = c.measureText(tag[0]).width + 16;
    art.rect(c, cx - tw / 2, 106, tw, 20, tag[1]);
    text(c, tag[0], cx, 116, 12, '#fff4e0', 'center', '700');
    let y = 146;
    for (const line of wrap(c, stage.brief || '', w - 40, 13)) { text(c, line, x + 20, y, 13, INK); y += 19; }
    y += 8;
    const times = ['10–15', '15–20', '20–30', '30–40', '40–50', '40–55', '40–55', '40–55', '40–55', '50–60'];
    const rows = [['过关目标', stage.goalText || '集齐四件信物，召龙撤离'],
      ['营地与时长', (stage.campMax || 4) + ' 级上限 · 预计 ' + times[chapter - 1] + ' 分钟']];
    if (stage.news) rows.push(['本章新开', stage.news]);
    if (stage.threat) rows.push(['新的威胁', stage.threat]);
    if (stage.hp) rows.push(['怪物强度', difficulty(stage)]);
    for (const [label, value] of rows) {
      art.rect(c, x + 20, y - 1, w - 40, 1, '#a98d5e');
      y += 14;
      text(c, label, x + 20, y, 12, FADED, 'left', '700');
      y += 19;
      for (const line of wrap(c, value, w - 40, 13)) { text(c, line, x + 20, y, 13, INK, 'left', '700'); y += 18; }
      y += 6;
    }
    if (status === 'current' && game.state === 'campaign') {
      text(c, '同行居民 ' + game.residents.length + ' 人 · 魔晶 ' + game.tokens, cx, 492, 12, FADED, 'center', '700');
    }
  }

  function draw(game) {
    const c = game.ctx, progress = game.chapter;
    c.imageSmoothingEnabled = false;
    c.drawImage(terrain(progress), 0, 0, MAP_W, MAP_H);
    drawRoad(c, game, progress);
    const pick = game.atlasPick || progress;
    for (let chapter = 1; chapter <= STORY_CHAPTERS; chapter++) {
      const [x, y] = NODES[chapter], status = state(game, chapter);
      const hot = hovered(game, x - 20, y - 34, 40, 46);
      if (chapter === pick || hot) {
        const color = chapter === pick ? '#f2cc84' : '#cdbf9c';
        for (const [dx, dy, w, h] of [[-20, -36, 8, 2], [-20, -36, 2, 8], [12, -36, 8, 2], [18, -36, 2, 8],
          [-20, 10, 8, 2], [-20, 4, 2, 8], [12, 10, 8, 2], [18, 4, 2, 8]]) art.rect(c, x + dx, y + dy, w, h, color);
      }
      drawFlag(c, game, chapter, x, y, status);
      const label = status === 'locked' && chapter !== pick && !hot ? String(chapter) : chapter + ' · ' + STORY_STAGES[chapter].title;
      shadowText(c, label, x, y + 20, 12, status === 'locked' ? '#9a9ca6' : status === 'current' ? '#ffd9a0' : '#f6e6c0');
    }
    art.pixelText(c, '征途地图', 22, 34, { size: 13, scale: 2, weight: 500, threshold: 100,
      ramp: ['#fff1c9', '#f0c77d', '#c8873f'], outline: '#130c07', shadow: '#00000080' });
    shadowText(c, '第 ' + progress + ' / ' + STORY_CHAPTERS + ' 章', 24, 66, 13, '#e3d2b0', 'left');
    shadowText(c, game.modal === 'atlas' ? '点击旗帜查看章节 · Esc 返回' : '点击旗帜查看章节 · Enter 出征 · Esc 主菜单', MAP_W / 2, 584, 12, '#cdbf9c');
    scroll(game, pick);
  }

  function buttons(game) {
    const { button } = root.LastStandRealmView.parts;
    const nodes = [];
    for (let chapter = 1; chapter <= STORY_CHAPTERS; chapter++) {
      const [x, y] = NODES[chapter];
      nodes.push(button(x - 20, y - 34, 40, 46, null, () => { game.atlasPick = chapter; }));
    }
    if (game.modal === 'atlas') return [...nodes, { ...button(690, 512, 240, 50, '返回', () => { game.modal = 'pause'; game.atlasPick = null; }, 'Esc', true), style: 'plaque' }];
    const ready = !game.atlasPick || game.atlasPick === game.chapter;
    return [...nodes,
      { ...button(690, 512, 240, 50, ready ? '出征' : '回到当前章节', () => ready ? game.beginChapter() : (game.atlasPick = game.chapter),
        ready ? 'Enter · 第 ' + game.chapter + ' 章' : '', true), style: 'plaque' },
      button(560, 14, 88, 32, '主菜单', () => game.leaveCampaignMap())];
  }

  root.LongNightAtlas = { NODES, draw, buttons, terrain };
})(globalThis);
