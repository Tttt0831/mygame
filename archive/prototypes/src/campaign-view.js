(function (root) {
  'use strict';

  const { plane, box, ellipse, line, drawActor, drawWall, drawCrate, drawGenerator, shadow, SHOT_HEIGHT } = root.LastStandArena;
  const { WIDTH, HEIGHT, SIZE, COLS, ROWS, index, center, cell, clamp, distance } = root.LastStandMap;
  const { ROLES, JOBS, PHASES, TEAM_MAX, CAMP_ALERT, NEST_RANGE } = root.LastStandCampaign;
  const PANEL = '#112328f5', EDGE = '#446268', TEXT = '#f0ecd9', MUTED = '#a9c3bc', GOLD = '#e9b879';
  const SITES = { camp: '#80d8c3', refugee: '#dcca90', nest: '#e18171', material: '#8ec9eb', pad: '#bdb0ee' };
  const ROLE_MODELS = { resident: 'scavenger', archer: 'guard', warrior: 'warrior', builder: 'builder', farmer: 'farmer' };
  const PHASE_COLOR = { day: '#eec393', night: '#a0bce7', blood: '#f38c83', clear: '#94e6d4' };

  function button(x, y, w, h, title, run, note = '', active = false) {
    return { x, y, w, h, title, run, note, active };
  }

  function pageButtons(game, items, make, rows = 6) {
    const offset = game.page * rows;
    const result = items.slice(offset, offset + rows).map(make);
    if (game.page > 0) result.push(button(260, 482, 66, 36, '上一页', () => game.page--));
    if (offset + rows < items.length) result.push(button(634, 482, 66, 36, '下一页', () => game.page++));
    return result;
  }

  function buttons(game) {
    if (game.state === 'menu' || game.state === 'lost') {
      return [button(364, 341, 232, 55, game.state === 'menu' ? '开始第一轮' : '重新出征', () => game.restart(), '', true)];
    }
    if (game.state === 'safe') {
      return [
        ...pageButtons(game, game.safe, (person, i) => button(262 + i % 2 * 226, 226 + Math.floor(i / 2) * 68, 209, 53,
          ROLES[person.role].name + ' #' + person.id, () => game.togglePerson(person.id),
          game.selected.has(person.id) ? '随队出征' : '留守安全营地', game.selected.has(person.id))),
        button(364, 462, 232, 55, game.retrying ? '重新出征' : '开始下一轮', () => game.depart(), '已选 ' + game.selected.size + ' / ' + TEAM_MAX, true)
      ];
    }
    if (game.modal === 'raid') {
      return [button(745, 110, 55, 34, '关闭', () => { game.modal = null; }),
        ...game.discoveredNests().map((nest, i) => button(187 + 196 * i, 187, 184, 46, '巢穴 ' + nest.id,
          () => { if (nest.hp > 0) game.raidTarget = nest; }, nest.hp > 0 ? '耐久 ' + nest.hp + '/' + nest.maxHp : '修复 ' + Math.ceil(nest.repair) + 's', game.raidTarget === nest)),
        ...pageButtons(game, game.raidCandidates(), (person, i) => button(187 + i % 3 * 196, 267 + Math.floor(i / 3) * 62, 184, 49,
          ROLES[person.role].name + ' #' + person.id, () => game.togglePerson(person.id),
          game.selected.has(person.id) ? '已选派' : '留守营地', game.selected.has(person.id))),
        button(364, 460, 232, 56, '进攻指定巢穴', () => game.dispatchRaid(), '已选 ' + game.selected.size + ' 人', true)];
    }
    if (game.modal === 'map') {
      const close = button(751, 99, 55, 34, '关闭', () => { game.modal = null; });
      const sites = mapSites(game);
      return [close, ...sites.map(site => {
        const p = mapPoint(site, 142, 148, 676, 338);
        return button(p.x - 11, p.y - 11, 22, 22, null, () => { game.tracked = site; game.modal = null; });
      })];
    }
    const action = game.interaction();
    return [
      button(775, 12, 171, 86, null, () => game.openModal('map')),
      ...JOBS.map((role, i) => button(13 + 113 * i, 540, 105, 49,
        ROLES[role].name, () => game.train(role), ROLES[role].cost + ' 金 · ' + (i + 1))),
      button(465, 540, 106, 49, game.camp.level === 3 ? '修复营地' : '升级营地', () => game.upgrade(),
        (game.camp.level === 3 ? 6 : 8 + game.camp.level * 4) + ' 金 · R'),
      button(579, 540, 102, 49, '远征', () => game.prepareRaid(), game.raid ? '行动中' : '战士 + 弓箭手 · Q'),
      button(689, 540, game.flare ? 148 : 257, 49, action ? action.label : '互动', () => game.interact(), action ? 'F' : '靠近地点 · F', !!action),
      ...(game.flare ? [button(844, 540, 102, 49, game.gathering ? '取消集结' : '集结居民', () => game.toggleGather(), 'X')] : [])
    ];
  }

  function drawButton(game, b) {
    if (!b.title) return;
    game.roundRect(b.x, b.y, b.w, b.h, 7, b.active ? '#a47a54' : '#213a40', b.active ? '#f1c895' : EDGE);
    game.text(b.title, b.x + b.w / 2, b.y + b.h * (b.note ? 0.35 : 0.5), b.w > 175 ? 17 : 14, TEXT, 'center', '700');
    if (b.note) game.text(b.note, b.x + b.w / 2, b.y + b.h * 0.73, 10, b.active ? '#ffebca' : MUTED, 'center');
  }

  function mapSites(game) {
    const map = game.map;
    return [
      { ...game.camp, kind: 'camp', label: '主营地' },
      ...map.refugees.map(site => ({ ...site, kind: 'refugee', label: '难民营' })),
      ...map.materials.filter(site => !site.taken).map(site => ({ ...site, kind: 'material', label: site.name })),
      ...map.nests.map(site => ({ ...site, kind: 'nest', label: '巢穴 ' + site.id })),
      { ...map.helipad, kind: 'pad', label: '着陆点' }
    ].filter(site => game.exploration.has(site));
  }

  function mapPoint(point, x, y, w, h) { return { x: x + point.x / WIDTH * w, y: y + point.y / HEIGHT * h }; }

  function drawMap(game, x, y, w, h, large) {
    const c = game.ctx;
    game.roundRect(x, y, w, h, 7, '#142227', '#45636a');
    c.fillStyle = '#2a4b49';
    for (let row = 0; row < ROWS; row++) {
      for (const [first, last] of game.exploration.spans(row, 0, COLS, 1)) {
        c.fillRect(x + first * w / COLS, y + row * h / ROWS, (last - first) * w / COLS, h / ROWS);
      }
    }
    for (let i = 1; i < 8; i++) {
      line(c, { x: x + i * w / 8, y }, { x: x + i * w / 8, y: y + h }, '#42636655');
      if (i < 4) line(c, { x, y: y + i * h / 4 }, { x: x + w, y: y + i * h / 4 }, '#42636655');
    }
    for (const site of mapSites(game)) {
      const p = mapPoint(site, x, y, w, h);
      const radius = large ? 6 : 2.5;
      ellipse(c, p.x, p.y, radius, radius, site.kind === 'nest' && site.hp <= 0 ? '#64646a' : SITES[site.kind]);
      if (large) game.text(site.label, p.x, p.y + 15, 13, TEXT, 'center');
    }
    const p = mapPoint(game.player, x, y, w, h);
    ellipse(c, p.x, p.y, large ? 6 : 3, large ? 6 : 3, '#fff7da', '#18232d');
    if (game.tracked && game.exploration.has(game.tracked)) {
      const mark = mapPoint(game.tracked, x, y, w, h);
      ellipse(c, mark.x, mark.y, large ? 10 : 5, large ? 10 : 5, null, GOLD);
    }
  }

  function grounds(game) {
    const c = game.ctx;
    const x0 = clamp(Math.floor((game.camera.x - 130) / SIZE), 0, COLS - 1);
    const x1 = clamp(Math.ceil((game.camera.x + 1080) / SIZE), 0, COLS - 1);
    const y0 = clamp(Math.floor((game.camera.y - 100) / SIZE), 0, ROWS - 1);
    const y1 = clamp(Math.ceil((game.camera.y + 670) / SIZE), 0, ROWS - 1);
    const offset = game.local({ x: 0, y: 0 });
    const left = offset.x + x0 * SIZE, top = offset.y + y0 * SIZE;
    plane(c, left, top, (x1 - x0 + 1) * SIZE, (y1 - y0 + 1) * SIZE, 0, '#344744');
    for (let row = y0; row <= y1; row++) {
      for (let col = x0; col <= x1; col++) {
        const dx = col - 50, dy = row - 25;
        const road = dy === 0 || dx === 0;
        const tone = (row * 119 + col * 197 + (col ^ row) * 37) % 9;
        const x = offset.x + col * SIZE, y = offset.y + row * SIZE;
        if (road) plane(c, x, y, SIZE, SIZE, 0, '#48534c', '#20363860');
        else if (tone <= 2) plane(c, x, y, SIZE, SIZE, 0, ['#30423f', '#384e49', '#3b4b42'][tone]);
        if (road && (col + row) % 2 === 0) plane(c, x + 16, y + 18, dy === 0 ? 15 : 4, dy === 0 ? 3 : 13, 0, '#a99c6766');
        if (tone === 1 && !road) {
          const p = game.screen({ x: col * SIZE + 9, y: row * SIZE + 9 });
          line(c, p, { x: p.x + 6, y: p.y - 3 }, '#6f806148', 1.5);
        }
      }
    }
    return { x0, x1, y0, y1 };
  }

  function drawResource(game, p, site) {
    const c = game.ctx;
    const at = game.screen(site);
    const count = site.stock;
    if (site.role === 'builder') {
      for (let i = 0; i < 4; i++) {
        const x = at.x + i * 10 - 15, y = at.y + (i % 2) * 10;
        ellipse(c, x, y + 1, 8, 5, '#162a27');
        c.fillStyle = '#80694d'; c.fillRect(x - 2, y - 11, 4, 14);
        if (i < count) {
          ellipse(c, x + 1, y - 19, 12, 11, '#254e41', '#547460');
          ellipse(c, x - 2, y - 25, 7, 6, '#577759');
        }
      }
    } else if (site.role === 'farmer') {
      plane(c, p.x - 22, p.y - 17, 44, 34, 0, '#6c5944', '#b2a578');
      for (let i = 0; i < count; i++) plane(c, p.x - 17 + i * 10, p.y - 13, 3, 24, 0, '#b9b078');
    } else {
      for (let i = 0; i < count; i++) {
        const x = at.x + (i % 2) * 14 - 9 + Math.sin(game.clock * 2 + i) * 3, y = at.y + (i >= 2 ? 8 : -7);
        ellipse(c, x, y, 6, 3, '#192f2b');
        ellipse(c, x, y - 4, 6, 3.5, '#bdac92');
        ellipse(c, x + 4, y - 7, 3, 3, '#d5bca0');
      }
    }
  }

  function mark(game, world, label, color) {
    const p = game.screen(world);
    game.roundRect(p.x - 52, p.y - 62, 104, 20, 5, '#0e2428e8');
    game.text(label, p.x, p.y - 52, 11, color, 'center', '700');
  }

  function drawNestZone(game, site) {
    const c = game.ctx, destroyed = site.hp <= 0, active = site.alert && !destroyed;
    c.beginPath();
    for (let i = 0; i < 36; i++) {
      const angle = Math.PI * 2 * i / 36;
      const p = game.screen({ x: site.x + Math.cos(angle) * NEST_RANGE, y: site.y + Math.sin(angle) * NEST_RANGE });
      if (i === 0) c.moveTo(p.x, p.y);
      else c.lineTo(p.x, p.y);
    }
    c.closePath();
    if (!destroyed) { c.fillStyle = active ? '#e869492e' : '#b9513816'; c.fill(); }
    c.strokeStyle = destroyed ? '#87798555' : active ? '#eb916c' : '#cb775ba0';
    c.lineWidth = 1.5;
    c.stroke();
  }

  function world(game) {
    const c = game.ctx, map = game.map, items = [];
    const bounds = grounds(game);
    function visible(point) {
      const p = game.screen(point);
      return p.x > -95 && p.x < 1055 && p.y > 65 && p.y < 627;
    }
    function add(point, draw, size = 0) {
      if (!game.exploration.has(point) || !visible(point)) return;
      const p = game.local(point);
      if (size) shadow(c, p.x, p.y, size, 7);
      items.push({ depth: point.y, draw: () => draw(p) });
    }
    for (let y = bounds.y0; y <= bounds.y1; y++) {
      for (let x = bounds.x0; x <= bounds.x1; x++) {
        const i = index(x, y);
        if (map.ruins.has(i)) add(center(i), p => drawCrate(c, p.x, p.y), 16);
        const wall = game.walls.get(i);
        if (wall) add(wall, p => drawWall(c, p.x, p.y, wall.hp), 17);
      }
    }
    if (visible(game.camp)) {
      const p = game.local(game.camp), on = game.screen(game.camp);
      plane(c, p.x - 72, p.y - 54, 144, 108, 0, '#476662', '#76a397');
      ellipse(c, on.x, on.y, CAMP_ALERT * 0.92, CAMP_ALERT * 0.73, null, '#8fbcaa36');
      add(game.camp, at => drawGenerator(c, at.x, at.y, game.camp.level, game.clock), 21);
    }
    for (const site of map.refugees) add(site, p => {
      box(c, p.x - 22, p.y - 16, 44, 32, 0, 24, ['#a99c6b', '#58503d', '#77674c'], '#514a3b');
      plane(c, p.x - 18, p.y - 13, 36, 7, 24, '#cbc093');
      mark(game, site, '难民营 · ' + site.count + ' 人', SITES.refugee);
    }, 21);
    for (const site of map.nests) {
      const destroyed = site.hp <= 0, active = site.alert && !destroyed;
      const at = game.screen(site);
      if (game.exploration.has(site) && at.x > -180 && at.x < 1140 && at.y > -160 && at.y < 740) drawNestZone(game, site);
      for (const i of site.footprint) add(center(i), p => {
        const main = i === site.cell;
        const height = destroyed ? (main ? 10 : 5) : main ? 36 : 17;
        box(c, p.x - 20, p.y - 20, 40, 40, 0, height,
          destroyed ? ['#5d565e', '#3b3742', '#4b4149'] : ['#84564c', '#482d36', '#673e40'], '#362a32');
        const top = game.screen(center(i), height);
        ellipse(c, top.x, top.y, main ? 14 : 9, main ? 9 : 5,
          destroyed ? '#29232a' : main ? '#3b1e29' : '#a27360', destroyed ? '#825f67' : active ? '#f19d74' : '#b9826b');
        if (main) mark(game, site, '巢穴 ' + site.id + (destroyed ? ' · 修复中' : active ? ' · 警戒' : ' · ' + site.hp + '/' + site.maxHp), SITES.nest);
      }, 16);
    }
    for (const site of map.resources) add(site, p => drawResource(game, p, site));
    for (const site of map.materials) if (!site.taken) add(site, p => {
      box(c, p.x - 12, p.y - 10, 24, 20, 0, 12, ['#91bed1', '#345369', '#54839a'], '#234957');
      mark(game, site, site.name, SITES.material);
    }, 10);
    if (game.exploration.has(map.helipad) && visible(map.helipad)) {
      const p = game.local(map.helipad), at = game.screen(map.helipad);
      plane(c, p.x - 44, p.y - 36, 88, 72, 0, '#414657', '#a99fc0');
      ellipse(c, at.x, at.y, 31, 23, null, '#c8bbde');
      game.text('H', at.x, at.y, 24, '#ddd1ee', 'center', '800');
      if (game.helicopter && game.helicopter.arrival <= 0) add(map.helipad, local => {
        box(c, local.x - 34, local.y - 14, 61, 29, 10, 19, ['#a4b0aa', '#3c5c5b', '#657f78'], '#263e43');
        const p = game.screen(map.helipad, 40);
        const dx = Math.cos(game.clock * 25) * 60, dy = Math.sin(game.clock * 25) * 16;
        line(c, { x: p.x - dx, y: p.y - dy }, { x: p.x + dx, y: p.y + dy }, '#d3dbdcb5', 3);
      }, 28);
      else mark(game, map.helipad, '直升机着陆点', SITES.pad);
    }
    for (const item of game.loot) add(item, () => {
      const p = game.screen(item, 5);
      ellipse(c, p.x, p.y, 5, 3.5, item.kind === 'coins' ? GOLD : '#e18cbe', '#e7c7b2');
    });
    for (const person of game.residents) add(person, p => {
      drawActor(game, { ...person, ...p }, ROLE_MODELS[person.role], person.angle);
      const at = game.screen(person, 44);
      if (!person.arrived || person.carrying || game.raid && game.raid.team.includes(person)) {
        ellipse(c, at.x, at.y, 3, 3, !person.arrived ? MUTED : person.carrying ? GOLD : '#f1aac5');
      }
    }, 11);
    for (const enemy of game.enemies) add(enemy, p => drawActor(game, { ...enemy, ...p }, enemy.heavy ? 'heavy' : 'enemy', enemy.angle), 13);
    add(game.player, p => drawActor(game, { ...game.player, ...p }, 'player', game.player.angle), 12);
    for (const shot of game.shots) add(shot, () => {
      const head = game.screen(shot, SHOT_HEIGHT);
      const tail = game.screen({ x: shot.x - shot.vx * 0.018, y: shot.y - shot.vy * 0.018 }, SHOT_HEIGHT);
      line(c, tail, head, shot.color, 2.5);
    });
    if (game.pointer.hover && !game.touchMode && !game.modal && game.state === 'playing') {
      const target = game.worldPoint(game.pointer.x, game.pointer.y);
      const i = cell(target.x, target.y);
      if (i >= 0 && distance(game.player, target) < 136) {
        const p = game.local(center(i));
        plane(c, p.x - 18, p.y - 18, 36, 36, 0, '#e9c78830', '#e3c38e91');
      }
    }
    const offset = game.local({ x: 0, y: 0 });
    for (let row = bounds.y0; row <= bounds.y1; row++) {
      for (const [first, last] of game.exploration.spans(row, bounds.x0, bounds.x1 + 1, 0)) {
        plane(c, offset.x + first * SIZE, offset.y + row * SIZE, (last - first) * SIZE, SIZE, 0, '#1a2b32', '#1a2b32');
      }
    }
    items.sort((a, b) => a.depth - b.depth);
    for (const item of items) item.draw();
    for (const effect of game.effects) {
      if (game.exploration.has(effect.from) && game.exploration.has(effect.to)) {
        line(c, game.screen(effect.from, 16), game.screen(effect.to, 12), effect.color, 2);
      }
    }
    if (game.night || game.phase === 'clear') {
      c.fillStyle = game.phase === 'blood' ? '#7b1f3042' : game.night ? '#111a5144' : '#39746c24';
      c.fillRect(0, 0, 960, 600);
    }
    if (game.pointer.hover && !game.touchMode && game.state === 'playing' && !game.modal && game.pointer.y > 103 && game.pointer.y < 531) {
      ellipse(c, game.pointer.x, game.pointer.y, 6, 6, null, '#f6deb0');
    }
  }

  function bar(game, x, y, w, value, max, color) {
    game.roundRect(x, y, w, 6, 3, '#304649');
    if (value > 0) game.roundRect(x, y, w * Math.min(1, value / max), 6, 3, color);
  }

  function guidance(game) {
    if (game.helicopter) return '直升机 ' + (game.helicopter.arrival > 0 ? Math.ceil(game.helicopter.arrival) + ' 秒抵达' : '已着陆') +
      '  ·  居民集结 ' + game.boarded.length + ' / ' + game.residents.length;
    if (game.flare) return game.gathering ? '居民正在集结 ' + game.boarded.length + ' / ' + game.residents.length : '携带信号弹前往东南着陆点，在清明之时发射';
    if (game.assembled) return '材料已集齐，回到 2 级主营地组装信号弹';
    if (!game.residents.length) return '向营地外探索，找到难民营后花 3 金币招募居民';
    if (!game.residents.some(p => p.arrived)) return '护送居民回到主营地';
    if (!game.residents.some(p => p.role !== 'resident')) return '回营转职，让居民开始生产金币';
    return '搜索各地材料 · 利用地图追踪难民营、巢穴和着陆点';
  }

  function hud(game) {
    game.roundRect(13, 12, 750, 85, 10, PANEL, EDGE);
    game.text('长夜归途', 28, 35, 20, TEXT, 'left', '800');
    game.text('第 ' + game.chapter + ' 轮 · 第 ' + game.day + ' 日', 29, 69, 12, MUTED);
    game.text(PHASES[game.phase][0] + '  ' + Math.ceil(game.phaseLeft) + 's', 185, 34, 17, PHASE_COLOR[game.phase]);
    game.text(game.phase === 'day' ? (game.day % 3 === 0 ? '下一阶段  血月' : '下一阶段  夜袭') : game.night ? '下一阶段  清明' : '下一阶段  白昼', 185, 69, 11, MUTED);
    game.text('玩家 ' + Math.max(0, game.player.hp) + '/' + game.player.maxHp, 330, 32, 11, TEXT);
    game.text('营地 Lv' + game.camp.level + '  ' + Math.max(0, game.camp.hp) + '/' + game.camp.maxHp, 330, 63, 11, TEXT);
    bar(game, 330, 42, 124, game.player.hp, game.player.maxHp, '#eb9f85');
    bar(game, 330, 73, 124, game.camp.hp, game.camp.maxHp, '#82cbb4');
    game.text('金币 ' + game.coins, 486, 33, 17, GOLD);
    game.text('怪物货币 ' + game.tokens, 486, 68, 12, '#ddabc8');
    game.text('居民 ' + game.residents.length, 641, 33, 15, TEXT);
    game.text(game.flare ? '信号弹已就绪' : '材料 ' + game.materialCount + '/3', 641, 68, 12, '#aacbe7');
    drawMap(game, 775, 12, 171, 86, false);
    game.roundRect(224, 104, 512, 32, 6, '#112328d9', '#557073');
    game.text(game.messageTimer > 0 ? game.message : guidance(game), 480, 120, 14, game.messageTimer > 0 ? GOLD : TEXT, 'center');
    if (game.tracked && game.exploration.has(game.tracked)) {
      const p = game.screen(game.tracked);
      const mark = { x: clamp(p.x, 35, 925), y: clamp(p.y, 155, 516) };
      const meters = Math.ceil(distance(game.tracked, game.player) / SIZE);
      if (meters > 2) {
        ellipse(game.ctx, mark.x, mark.y, 8, 8, '#182b30', GOLD);
        game.text(meters + ' 格', mark.x, mark.y + 16, 11, GOLD, 'center');
      }
    }
  }

  function overlay(game) {
    const c = game.ctx;
    c.fillStyle = '#0a1721cc'; c.fillRect(0, 0, 960, 600);
    if (game.state === 'menu' || game.state === 'lost') {
      game.roundRect(230, 156, 500, 272, 15, PANEL, EDGE);
      game.text(game.state === 'menu' ? '长夜归途' : '主营地沦陷', 480, 229, 51, TEXT, 'center', '800');
      game.text(game.state === 'menu' ? '招募居民，守住营地，呼叫直升机撤离' : '重新组织队伍，从新区域开始', 480, 293, 18, MUTED, 'center');
      return;
    }
    if (game.state === 'safe') {
      game.roundRect(233, 96, 494, 439, 15, PANEL, EDGE);
      game.text('安全营地', 480, 145, 33, TEXT, 'center', '800');
      game.text(game.retrying ? '选派留守居民，再次出征' : '本轮已撤出 ' + game.rescued + ' 人 · 选派下一轮同行者', 480, 187, 15, MUTED, 'center');
      if (!game.safe.length) game.text('暂无可选派居民，可独自开始下一轮', 480, 311, 16, MUTED, 'center');
    } else if (game.modal === 'map') {
      game.roundRect(120, 83, 720, 460, 15, PANEL, EDGE);
      game.text('区域地图', 145, 119, 25, TEXT, 'left', '800');
      game.text('已探索 ' + Math.floor(game.exploration.count / (COLS * ROWS) * 100) + '%', 722, 119, 14, MUTED, 'right');
      drawMap(game, 142, 148, 676, 338, true);
      game.text('深色区域尚未探索 · 点击已发现地点追踪 · 灰色巢穴正在修复', 480, 516, 14, MUTED, 'center');
    } else if (game.modal === 'raid') {
      game.roundRect(155, 92, 666, 441, 15, PANEL, EDGE);
      game.text('组织巢穴远征', 188, 135, 29, TEXT, 'left', '800');
      game.text('选择一座巢穴，并选派至少一名战士和一名弓箭手', 188, 164, 13, MUTED);
    }
    if (game.messageTimer > 0 && game.state !== 'menu' && game.state !== 'lost') game.text(game.message, 480, 561, 15, GOLD, 'center');
  }

  function draw(game) {
    const c = game.ctx, v = game.view;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#101b23'; c.fillRect(0, 0, game.canvas.width, game.canvas.height);
    c.setTransform(v.scale, 0, 0, v.scale, v.ox, v.oy);
    c.save(); c.beginPath(); c.rect(0, 0, 960, 600); c.clip();
    c.fillStyle = '#243b3b'; c.fillRect(0, 0, 960, 600);
    world(game);
    hud(game);
    if (game.touchMode && game.state === 'playing' && !game.modal) game.drawTouch();
    if (game.modal || game.state !== 'playing') overlay(game);
    for (const b of buttons(game)) drawButton(game, b);
    c.restore();
  }

  root.LastStandCampaignView = { draw, buttons };
})(globalThis);
