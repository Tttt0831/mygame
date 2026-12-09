(function (root) {
  'use strict';

  const CENTER_X = 480, VIEW_Y = 324, WORLD_Y = 300;
  const DEPTH_SCALE = 0.73;
  const SHOT_HEIGHT = 20;
  const TAU = Math.PI * 2;
  const CRATE = ['#748881', '#36494c', '#4b605c'];
  const WALL = ['#c6a16d', '#5d4137', '#89614a'];
  const STEEL = ['#59717a', '#273c46', '#3a535b'];
  const CORE = ['#608d88', '#21464a', '#35645f'];

  function widthScale(worldY) {
    return 0.92 + (worldY - WORLD_Y) * 0.00032;
  }

  function project(x, y, height = 0) {
    return { x: CENTER_X + (x - CENTER_X) * widthScale(y), y: VIEW_Y + (y - WORLD_Y) * DEPTH_SCALE - height };
  }

  function unproject(x, y, height = 0) {
    const worldY = WORLD_Y + (y - VIEW_Y + height) / DEPTH_SCALE;
    return { x: CENTER_X + (x - CENTER_X) / widthScale(worldY), y: worldY };
  }

  function polygon(c, points, fill, stroke) {
    c.beginPath();
    c.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) c.lineTo(points[i].x, points[i].y);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
  }

  function corners(x, y, w, d, z) {
    return [project(x, y, z), project(x + w, y, z), project(x + w, y + d, z), project(x, y + d, z)];
  }

  function plane(c, x, y, w, d, z, fill, stroke) {
    polygon(c, corners(x, y, w, d, z), fill, stroke);
  }

  function box(c, x, y, w, d, base, height, colors, edge) {
    const bottom = corners(x, y, w, d, base);
    const top = corners(x, y, w, d, base + height);
    if (x >= CENTER_X) polygon(c, [top[0], top[3], bottom[3], bottom[0]], colors[1], edge);
    else if (x + w <= CENTER_X) polygon(c, [top[1], top[2], bottom[2], bottom[1]], colors[1], edge);
    polygon(c, [top[3], top[2], bottom[2], bottom[3]], colors[2], edge);
    polygon(c, top, colors[0], edge);
  }

  function line(c, a, b, color, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  }

  function ellipse(c, x, y, rx, ry, fill, stroke) {
    c.save(); c.translate(x, y); c.scale(rx, ry);
    c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.restore();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
  }

  function shadow(c, x, y, rx, ry) {
    const p = project(x, y);
    ellipse(c, p.x + 6, p.y + 5, rx + 5, ry + 3, '#07131652');
    ellipse(c, p.x + 1, p.y + 2, rx, ry, '#0a1418a6');
  }

  function drawDeck(c, map, clock) {
    const { x, y, cols, rows, size, spawns } = map;
    const w = cols * size, d = rows * size;
    plane(c, x - 11, y - 10, w + 49, d + 49, -24, '#08141a87');
    box(c, x - 15, y - 15, w + 30, d + 30, -23, 23,
      ['#566462', '#192a31', '#293c43'], '#101c23');
    plane(c, x - 8, y - 8, w + 16, d + 16, 0, '#33474b', '#82918a');
    plane(c, x, y, w, d, 0, '#34464a');
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const tone = (col * 23 + row * 47) % 13;
        if (tone < 3) plane(c, x + col * size, y + row * size, size, size, 0,
          ['#304146', '#3a4b4d', '#3a4948'][tone]);
      }
    }
    for (let col = 0; col <= cols; col++) {
      const edge = x + col * size;
      line(c, project(edge, y), project(edge, y + d), '#1b2e35a6');
    }
    for (let row = 0; row <= rows; row++) {
      const edge = y + row * size;
      line(c, project(x, edge), project(x + w, edge), '#1b2e35a6');
    }
    for (let col = 0; col < cols; col++) {
      const side = x + col * size;
      line(c, project(side + 2, y + d + 11, -8), project(side + 32, y + d + 11, -8), '#62726e', 1.5);
      const px = side + 7 + (col * 13) % 29;
      line(c, project(px, y + 14 + col * 19 % d), project(px + 7, y + 14 + col * 19 % d), '#9caa8d33');
    }
    for (let col = 1; col < cols - 1; col++) {
      const px = x + col * size + 11;
      plane(c, px, y + d * 0.5 - 1, 15, 2, 0, '#a6a47c76');
    }
    plane(c, x + w / 2 - 24, y + d / 2 - 4, 88, 52, 0, '#395251', '#779088');
    for (const [col, row] of spawns) {
      const px = x + col * size + 3, py = y + row * size + 3;
      plane(c, px, py, size - 6, size - 6, 0, '#523c3d', '#ba7860');
      for (let i = 0; i < 3; i++) {
        const start = px + 5 + i * 9;
        line(c, project(start, py + 28), project(start + 5, py + 20), '#a06050', 2);
      }
      const light = project(px + 17, py + 7);
      ellipse(c, light.x, light.y, 6, 3, '#ff775b54');
      ellipse(c, light.x, light.y, 2.4, 1.5,
        Math.sin(clock * 3.6 + col + row) > -0.5 ? '#ffc297' : '#b66b55');
    }
  }

  function drawCrate(c, x, y) {
    box(c, x - 17, y - 17, 34, 34, 0, 22, CRATE, '#283c40');
    plane(c, x - 13, y - 13, 26, 26, 22, '#657a73', '#a0ab93');
    for (const offset of [-10, 7]) {
      plane(c, x + offset, y - 17, 3, 34, 22, '#b0b39b');
      line(c, project(x + offset + 1, y + 17, 22), project(x + offset + 1, y + 17, 2), '#849486', 2);
    }
    line(c, project(x - 15, y + 17, 8), project(x + 15, y + 17, 8), '#263c40', 2);
  }

  function drawWall(c, x, y, hp) {
    box(c, x - 18, y - 18, 36, 36, 0, 7, WALL, '#443633');
    box(c, x - 16, y - 13, 32, 26, 7, 14, WALL, '#533c36');
    plane(c, x - 12, y - 9, 24, 18, 21, '#b08a63', '#e3bd87');
    for (const offset of [-13, 11]) {
      plane(c, x + offset, y - 14, 3, 28, 21, '#e4bc7e');
      line(c, project(x + offset + 1, y + 13, 21), project(x + offset + 1, y + 13, 7), '#ac8861', 3);
    }
    if (hp < 4) line(c, project(x - 6, y - 6, 21), project(x + 7, y + 7, 21), '#583e35', 2);
  }

  function drawGenerator(c, x, y, level, clock) {
    const height = 42 + level * 5;
    const light = project(x, y, height);
    const glow = c.createRadialGradient(light.x, light.y, 5, light.x, light.y, 61);
    glow.addColorStop(0, 'rgba(105,255,213,' + (0.25 + Math.sin(clock * 3) * 0.06) + ')');
    glow.addColorStop(1, '#5df0c900');
    c.fillStyle = glow; c.fillRect(light.x - 61, light.y - 61, 122, 122);
    box(c, x - 21, y - 19, 42, 38, 0, 9, STEEL, '#1a363c');
    box(c, x - 16, y - 15, 32, 30, 9, 23, CORE, '#193b3f');
    box(c, x - 10, y - 10, 20, 20, 32, height - 32, ['#c1f7d9', '#448779', '#73d9bb'], '#2c6d64');
    plane(c, x - 6, y - 6, 12, 12, height, '#edffe9');
    for (const offset of [-11, -5, 1, 7]) {
      line(c, project(x + offset, y + 15, 21), project(x + offset + 3, y + 15, 21), '#a9f2ce', 2);
    }
  }

  const ACTOR_COLORS = {
    player: { suit: '#b98351', armor: '#edc482', shade: '#69483c', head: '#f3cf96', face: '#243944' },
    guard: { suit: '#528099', armor: '#93cbd3', shade: '#344e63', head: '#a8d5dc', face: '#263d4d' },
    scavenger: { suit: '#987559', armor: '#cea978', shade: '#473b3e', head: '#e5bc91', face: '#41645e' },
    warrior: { suit: '#92767c', armor: '#d9abb2', shade: '#4f414e', head: '#dbb591', face: '#413550' },
    builder: { suit: '#a27946', armor: '#e2b771', shade: '#51443e', head: '#ecc081', face: '#37404a' },
    farmer: { suit: '#707e51', armor: '#bcc287', shade: '#454c38', head: '#e1bf9d', face: '#455640' },
    enemy: { suit: '#647b68', armor: '#91a784', shade: '#3f564d', head: '#b6c49a', face: '#9d433d' },
    heavy: { suit: '#815b53', armor: '#ad8170', shade: '#503b39', head: '#d3a68c', face: '#a03d32' }
  };

  function drawActor(game, entity, kind, angle) {
    const c = game.ctx, t = ACTOR_COLORS[kind];
    const p = project(entity.x, entity.y);
    const sx = kind === 'heavy' ? 1.32 : kind === 'scavenger' ? 0.82 : 1;
    const armored = kind === 'player' || kind === 'guard';
    const hostile = kind === 'enemy' || kind === 'heavy';
    const stride = entity.walking ? Math.sin(entity.stride) * 3 : 0;
    const bob = Math.abs(stride) * 0.55;
    const aimX = Math.cos(angle), aimY = Math.sin(angle);
    const aim = project(entity.x + aimX, entity.y + aimY);
    const direction = Math.sign(aim.y - p.y);

    c.save(); c.translate(p.x, p.y); c.scale(sx, sx);
    if (kind === 'player' && entity.invuln > 0 && Math.floor(game.clock * 12) % 2) c.globalAlpha = 0.48;
    if (kind === 'player') ellipse(c, 0, 0, 17, 9, '#eac18518', '#eac185b0');
    game.roundRect(-9, -11 + stride, 8, 12, 2, t.shade);
    game.roundRect(2, -11 - stride, 8, 12, 2, t.shade);
    game.roundRect(-10, -3 + stride, 9, 5, 2, '#202e36');
    game.roundRect(2, -3 - stride, 9, 5, 2, '#202e36');
    game.roundRect(-11, -27 - bob, 22, 19, 4, t.shade, '#202e36');
    game.roundRect(-10, -28 - bob, 21, 14, 4, t.suit);
    if (armored) game.roundRect(-7, -24 - bob, 14, 8, 2, t.armor);
    const armX = (aim.x - p.x) * 10, armY = (aim.y - p.y) * 7;
    if (hostile) {
      line(c, { x: -8, y: -22 - bob }, { x: -7 + armX, y: -18 + armY - bob }, t.suit, 6);
      line(c, { x: 8, y: -22 - bob }, { x: 9 + armX, y: -18 + armY - bob }, t.armor, 6);
    }
    game.roundRect(-8 + aimX * 2, -40 - bob, 16, 14, 4, t.head, '#27383c');
    game.roundRect(-6 + aimX * 2, -38 - bob, 12, 3, 1, t.armor);
    if (direction >= 0 || Math.abs(aimX) > 0.65) {
      if (hostile) {
        c.fillStyle = t.face;
        c.fillRect(-4 + aimX * 4, -33 - bob, 3, 2);
        c.fillRect(2 + aimX * 4, -33 - bob, 3, 2);
      } else game.roundRect(-5 + aimX * 4, -34 - bob, 10, 4, 1, t.face);
    }
    c.restore();

    if (armored) {
      const length = kind === 'player' ? 22 : 16;
      const start = project(entity.x + aimX * 5, entity.y + aimY * 5, SHOT_HEIGHT);
      const end = project(entity.x + aimX * length, entity.y + aimY * length, SHOT_HEIGHT);
      line(c, start, end, '#172630', 7);
      line(c, { x: start.x, y: start.y - 1 }, { x: end.x, y: end.y - 1 }, '#95a9ab', 2);
    }
    if (kind === 'warrior') {
      game.roundRect(p.x - 17, p.y - 25, 10, 16, 3, '#a28292', '#e3b4bf');
      line(c, { x: p.x + 11, y: p.y - 14 }, { x: p.x + 15, y: p.y - 31 }, '#d8d4d7', 3);
    }
    if (hostile && entity.hp < entity.maxHp) {
      const y = p.y - 44 * sx - bob;
      game.roundRect(p.x - 13, y, 26, 4, 2, '#182830');
      game.roundRect(p.x - 13, y, 26 * entity.hp / entity.maxHp, 4, 2, '#e58f75');
    }
  }

  function drawScene(game, map, aimColor) {
    const c = game.ctx;
    const backdrop = c.createLinearGradient(0, 90, 0, 600);
    backdrop.addColorStop(0, '#1c3138');
    backdrop.addColorStop(1, '#0b171e');
    c.fillStyle = backdrop; c.fillRect(0, 0, 960, 600);
    c.save(); c.translate(game.sceneOffset.x, game.sceneOffset.y);
    for (let y = -80; y <= 570; y += 65) {
      line(c, project(-80, y, -26), project(1070, y, -26), '#6b8f8c18');
    }
    for (let x = -70; x <= 1110; x += 110) {
      line(c, project(x, -80, -26), project(x, 610, -26), '#6b8f8c18');
    }
    drawDeck(c, map, game.clock);

    const core = map.center(map.core.x, map.core.y);
    const entries = [];
    function add(x, y, rx, ry, draw) {
      shadow(c, x, y, rx, ry);
      entries.push({ depth: y, draw });
    }
    for (const [col, row] of map.crates) {
      const p = map.center(col, row);
      add(p.x, p.y, 19, 11, () => drawCrate(c, p.x, p.y));
    }
    for (const wall of game.walls.values()) {
      const p = map.center(wall.x, wall.y);
      add(p.x, p.y, 19, 11, () => drawWall(c, p.x, p.y, wall.hp));
    }
    add(core.x, core.y, 22, 13, () => drawGenerator(c, core.x, core.y, game.coreLevel, game.clock));
    for (const guard of game.guards) add(guard.x, guard.y, 11, 6, () => drawActor(game, guard, 'guard', guard.angle || 0));
    for (let i = 0; i < game.scavengers; i++) {
      const p = { x: 460 + i * 80, y: 380 };
      add(p.x, p.y, 10, 5, () => drawActor(game, p, 'scavenger', Math.PI / 2));
    }
    for (const e of game.enemies) {
      const target = e.target ? map.center(e.target[0], e.target[1]) : core;
      const angle = Math.atan2(target.y - e.y, target.x - e.x);
      add(e.x, e.y, e.heavy ? 17 : 12, 7, () => drawActor(game, e, e.heavy ? 'heavy' : 'enemy', angle));
    }
    const p = game.player;
    add(p.x, p.y, 12, 7, () => drawActor(game, p, 'player', p.angle));
    for (const b of game.bullets) {
      entries.push({ depth: b.y, draw: () => {
        const head = project(b.x, b.y, SHOT_HEIGHT);
        const tail = project(b.x - b.vx * 0.018, b.y - b.vy * 0.018, SHOT_HEIGHT);
        line(c, tail, head, b.color, 2.5);
        ellipse(c, head.x, head.y, 2, 2, '#fff3cc');
      } });
    }
    const showAim = game.pointer.hover && !game.touchMode && game.state === 'playing';
    if (showAim) {
      const cell = game.wallCellAt(game.pointer.x, game.pointer.y);
      if (cell.x >= 0 && cell.x < map.cols && cell.y >= 0 && cell.y < map.rows) {
        plane(c, map.x + cell.x * map.size + 2, map.y + cell.y * map.size + 2,
          map.size - 4, map.size - 4, 0, '#e6b47d19', '#e6b47d80');
      }
    }
    entries.sort((a, b) => a.depth - b.depth);
    for (const entry of entries) entry.draw();

    for (const f of game.particles) {
      const age = 1 - f.life / f.max;
      const at = project(f.x, f.y, f.height + Math.sin(age * Math.PI) * 14);
      c.globalAlpha = f.life / f.max;
      c.fillStyle = f.color; c.fillRect(at.x, at.y, f.size, f.size);
    }
    c.globalAlpha = 1;
    for (const popup of game.popups) {
      const at = project(popup.x, popup.y, 42 + (0.8 - popup.life) * 24);
      game.text(popup.text, at.x + 1, at.y + 2, 13, '#16242c', 'center');
      game.text(popup.text, at.x, at.y, 13, '#ffe4a7', 'center');
    }
    c.restore();

    if (showAim) {
      const { x, y } = game.pointer;
      const at = game.worldPoint(x, y, SHOT_HEIGHT);
      if (at.x >= map.x && at.x <= map.x + map.cols * map.size && at.y >= map.y && at.y <= map.y + map.rows * map.size) {
        ellipse(c, x, y, 6, 6, null, aimColor);
        ellipse(c, x, y, 1.4, 1.4, '#fff6db');
      }
    }
  }

  root.LastStandArena = { drawScene, project, unproject, SHOT_HEIGHT, plane, box, line, ellipse, shadow,
    drawActor, drawCrate, drawWall, drawGenerator };
})(globalThis);
