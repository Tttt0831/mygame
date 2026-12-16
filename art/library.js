(function () {
  'use strict';

  const art = globalThis.LastStandRealmArt;
  const { project } = globalThis.LastStandArena;
  const p = { x: 80, y: 94 };
  const ACTIONS = { player: 'cast', chaplain: 'cast', farmer: 'farm', builder: 'build', warrior: 'slash', archer: 'draw', resident: 'equip', merchant: 'equip' };
  const MONSTER_ACTIONS = { scout: 'dash', priest: 'bless', ash: 'cast', coffin: 'build' };
  const actor = (kind, properties = {}) => (c, time, angle, state, playing) => {
    const profile = kind === 'boss' ? art.bossProfile(properties) : null;
    const position = profile ? { x: p.x, y: 102 } : p;
    art.shadow(c, position, profile?.floorShadow || 24, 9);
    const action = ACTIONS[kind] || MONSTER_ACTIONS[properties.kind] || 'slash';
    const motion = state === 'role' ? action : state === 'charge' ? 'charge' : null;
    const manualWork = motion === 'build' || motion === 'farm';
    const elapsed = manualWork ? playing ? time % (motion === 'farm' ? 3.2 : 2.65) : 0.46 : 0.12;
    const starts = time - elapsed;
    const cyclops = properties.kind === 'cyclops';
    const cyclopsSwing = cyclops && motion === 'slash';
    c.save();
    const fit = { cyclops: 0.68, priest: 0.76, breaker: 0.9, scout: 0.9 }[properties.kind];
    if (profile && fit) {
      c.translate(position.x, position.y);
      c.scale(fit, fit);
      c.translate(-position.x, -position.y);
    }
    art.actor(c, position, { angle, walking: state === 'walk', stride: time * 10 || 1,
      hurtUntil: state === 'hurt' ? time + 0.2 : 0,
      eyeOpen: cyclopsSwing ? 2.8 : 0,
      motion: motion ? { kind: motion, starts, until: starts + (manualWork ? 0.72 : 0.32) } : null, ...properties }, kind, time);
    c.restore();
  };
  const animal = kind => (c, time, angle, state) => {
    const signature = state === 'role';
    art.animal(c, p, { kind, angle, walking: state === 'walk' || (signature && kind !== 'bear'),
      stride: time * 10 || 1, alarm: signature ? 1 : 0,
      motion: signature && kind === 'bear' ? { kind: 'slash', until: time + 0.12 + Math.sin(time * 9) * 0.09 } : null,
      hurtUntil: state === 'hurt' ? time + 0.2 : 0 }, time);
  };
  const building = (name, ...args) => (c, time) => art[name](c, p, ...args, time);
  const farm = rank => c => {
    art.farmGarden(c, { x: 80, y: 68 });
    art.farmhouse(c, { x: 98, y: 62 }, rank);
  };
  const dragonPose = (mode, approach = 0) => (c, time, angle) => {
    c.save();
    const scale = 0.58;
    // cancel the flight lift so every pose sits in the card
    c.translate(84, 100 + (mode === 'landed' ? 0 : (1 - approach) * 34 * scale));
    c.scale(scale, scale);
    art.dragon(c, { x: 0, y: 0 }, time, mode, angle > 0, approach);
    c.restore();
  };
  const icon = name => c => art.icon(c, name, 63, 39, 3.5);
  const tile = (c, seed, path, defended = false, biome = 1, time = 0) => {
    const center = { x: 480, y: 300 };
    const screen = project(center.x, center.y);
    c.save();
    c.translate(80, 56);
    c.scale(2, 2);
    c.translate(-screen.x, -screen.y);
    art.groundTile(c, center, screen, seed, path, defended, { biome }, time);
    c.restore();
  };
  const groups = [
    { id: 'mount', title: '国王的坐骑', source: 'mount.js', items: [
      ['野外黑马', (c, time, angle) => art.horse(c, { x: 80, y: 98 }, { angle }, time)],
      ['骑马的国王', (c, time, angle, state) => art.mountedKing(c, { x: 79, y: 98 },
        { angle, mountAngle: angle, walking: state === 'walk' || state === 'role', stride: time * 14,
          motion: state === 'charge' ? { kind: 'cast', starts: time, until: time + 0.3 } : null },
        time, state === 'role')]
    ] },
    { id: 'residents', title: '国王与居民', source: 'actors.js', items: [
      ['国王', actor('player')], ['居民', actor('resident')], ['富商', actor('merchant')],
      ['建筑师', actor('builder')], ['高级建筑师', actor('builder', { tier: 1 })], ['农民', actor('farmer')],
      ['弓箭手', actor('archer')], ['高级弓箭手', actor('archer', { tier: 1 })],
      ['战士', actor('warrior')], ['重装战士', actor('warrior', { tier: 1 })], ['牧师', actor('chaplain')], ['高级牧师', actor('chaplain', { tier: 1 })],
      ['丛林猎手', actor('archer', { tier: 1, specialty: 'hunter' })], ['霰弹弩手', actor('archer', { tier: 1, specialty: 'scatter' })],
      ['盾卫', actor('warrior', { tier: 1, specialty: 'shield' })], ['刺客', actor('warrior', { tier: 1, specialty: 'assassin' })],
      ['护佑牧师', actor('chaplain', { tier: 1, specialty: 'ward' })], ['黑魔导师', actor('chaplain', { tier: 1, specialty: 'darkMage' })]
    ] },
    { id: 'monsters', title: '普通怪物', source: 'actors.js', items: [
      ['巡夜怪', actor('enemy', { kind: 'grunt' })], ['游猎怪', actor('enemy', { kind: 'scout' })],
      ['破墙兽', actor('enemy', { kind: 'breaker' })], ['咒祭者', actor('enemy', { kind: 'priest' })],
      ['孢囊兽', actor('enemy', { kind: 'seeder' })], ['孢芽怪', actor('enemy', { kind: 'whelp' })],
      ['灰骨投手', actor('enemy', { kind: 'ash' })], ['棺背怪', actor('enemy', { kind: 'coffin' })],
      ['荒原掠食者', actor('enemy', { kind: 'wanderer' }), 'wanderer.js'],
      ['荆棘巡夜怪（5 日）', actor('enemy', { kind: 'grunt', threatTier: 1 })],
      ['暮色卫兵（10 日）', actor('enemy', { kind: 'grunt', threatTier: 2 })],
      ['夜蝠（飞行）', actor('enemy', { kind: 'bat' })],
      ['血翼夜蝠（10 日）', actor('enemy', { kind: 'bat', threatTier: 2 })]
    ] },
    { id: 'bosses', title: '首领与精英', source: 'bosses.js', items: [
      ['独眼巨人', actor('boss', { kind: 'cyclops', hp: 76, maxHp: 76 })],
      ['裂岩巨兽', actor('boss', { kind: 'breaker', hp: 56, maxHp: 56 })],
      ['暮翼猎主', actor('boss', { kind: 'scout', hp: 48, maxHp: 48 })],
      ['腐冠祭司', actor('boss', { kind: 'priest', hp: 51, maxHp: 51 })]
    ] },
    { id: 'camp', title: '建筑与工事', source: 'structures.js', items: [
      ...['篝火', '茅屋', '大木屋', '石头城堡', '王家要塞'].map((label, level) =>
        [label, (c, time) => art.camp(c, { x: 80, y: level === 4 ? 109 : 98 }, time, level)]),
      ['难民营', building('tent', false)], ['富商帐篷', building('tent', true)],
      ...[['猎弓工坊', 'archer'], ['木匠棚', 'builder'], ['农具棚', 'farmer'], ['兵营', 'warrior'],
        ['兵营升阶 · 高级兵营', 'barracks'], ['修道院', 'priest'], ['商人银行', 'merchant']].map(([label, name]) => [label, building('lodge', name)]),
      ...['木墙', '石头矮墙', '石头高墙'].map((label, index) => [label, building('wall', { rank: index + 1 })]),
      ['营门白昼', building('wall', { rank: 1, gate: true })], ['营门关门', building('wall', { rank: 2, gate: true, closed: true })],
      ['营门门柱', building('wall', { rank: 2, gatePost: true })], ['小农舍', farm(1)],
      ['石砌农舍', farm(2)], ['三级农舍', farm(3)],
      ...[1, 2, 3].map(rank => [`${rank} 级弓塔`, building('tower', rank)]),
      ['攻城车', (c, time, angle, state, playing) => {
        const elapsed = playing ? time % 1.4 : 0.16;
        art.siegeCart(c, p, { angle, stride: state === 'walk' ? time * 28 : 0,
          motion: state === 'role' && elapsed < 0.6 ? { kind: 'throw', angle, starts: time - elapsed, until: time - elapsed + 0.6 } : null }, time);
      }],
      ['孢囊兽扎根', (c, time) => art.sporeRoots(c, p, time % 7 / 7)],
      ...[1, 2, 3].map(stage => ['孢囊小巢 ' + stage + ' 阶', building('satellite', stage)]),
      ['木棺掩体', building('coffin', true, 0)]
    ] },
    { id: 'monuments', title: '山洞魔窟、营地祭坛与飞龙', source: 'monuments.js', items: [
      ...[['山洞魔窟', {}], ['警戒魔窟', { alarm: true }], ['坍塌魔窟', { destroyed: true }]].map(([label, variant]) =>
        [label, (c, time) => {
          c.save(); c.translate(80, 75); c.scale(0.67, 0.67);
          art.cave(c, { x: 0, y: 0 }, { ...variant, clock: time });
          c.restore();
        }]),
      // the small corner lair uses the same cave at 0.62 of the main cave's size, as in the game
      ['小型魔窟', (c, time) => {
        c.save(); c.translate(80, 82); c.scale(0.67 * 0.62, 0.67 * 0.62);
        art.cave(c, { x: 0, y: 0 }, { clock: time });
        c.restore();
      }],
      ...[['就绪祭坛', 'ready'], ['召龙祭坛', 'summoning']].map(([label, state]) =>
        [label, (c, time) => {
          art.camp(c, { x: 80, y: 96 }, time, 3);
          art.campAltar(c, { x: 80, y: 96 }, state, time, 0.45);
        }]),
      ['古符遗迹', building('relic')],
      ['魔晶掉落', (c, time) => art.crystal(c, p, time, 4)],
      ['飞龙巡航', dragonPose('flight')],
      ['飞龙收翼', dragonPose('flight', 0.55)],
      ['飞龙落地', dragonPose('landed')]
    ] },
    { id: 'wildlife', title: '野生动物', source: 'wildlife.js', items: [
      ['兔子', animal('rabbit')], ['鹿', animal('deer')], ['熊', animal('bear')]
    ] },
    { id: 'landscape', title: '地形与植被', source: 'landscape.js', items: [
      ['大树', building('tree', 4, false)], ['小树', building('tree', 19, true)], ['岩石', building('stone', 3)], ['苔石', building('stone', 1)],
      ...['林下苔地', '野花草甸', '落叶地', '碎石坡', '浅湿地'].map((label, biome) => [label, (c, time) => tile(c, 24, 0, false, biome, time)]),
      ['土路', c => tile(c, 24, 2)],
      ['实际防区', c => tile(c, 16, false, true)]
    ] },
    { id: 'icons', title: '界面图标与祭坛部件', source: 'icons.js', items: [
      ...[['建造','build'], ['工坊','workshop'], ['升阶','rank'], ['地图','map'], ['互动','hand'], ['回防','shield'],
        ['远征','sword'], ['集结','signal'], ['弓箭手','bow'], ['木墙','wall'], ['营门','gate'], ['清理','clear'],
        ['农田','farm'], ['弓塔','tower'], ['攻城车','siege'], ['祭坛','altar'], ['篝火','fire'], ['法杖','staff'],
        ['炉铸基座','stone'], ['暮巢心核','gem'], ['商盟金印','seal'], ['引龙古符','rune']].map(([label,id]) => [label, icon(id)]),
      ['金币袋', c => art.coinPouch(c, 57, 32, 30)]
    ] }
  ];

  const frame = document.querySelector('#collections');
  const detail = document.querySelector('#detail');
  const detailName = document.querySelector('#detail-name');
  const detailSource = document.querySelector('#detail-source');
  const detailCanvas = document.querySelector('#detail-sprite');
  const detailContext = detailCanvas.getContext('2d');
  let focused = null;
  const cards = [];
  for (const group of groups) {
    const section = document.createElement('section');
    section.id = group.id;
    const header = document.createElement('header');
    const title = document.createElement('h2');
    title.textContent = group.title;
    const source = document.createElement('a');
    source.className = 'source';
    source.href = 'sprites/' + group.source;
    source.textContent = group.source;
    header.append(title, source);
    const grid = document.createElement('div');
    grid.className = 'grid';
    for (const [label, render, file = group.source] of group.items) {
      const card = document.createElement('figure');
      card.className = 'card';
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 112;
      canvas.setAttribute('aria-hidden', 'true');
      const preview = document.createElement('button');
      preview.type = 'button';
      preview.className = 'preview';
      preview.setAttribute('aria-label', '放大查看' + label);
      preview.append(canvas);
      preview.addEventListener('click', () => {
        focused = render;
        detailName.textContent = label;
        detailSource.href = 'sprites/' + file;
        detailSource.textContent = file;
        detail.showModal();
        refresh();
      });
      const caption = document.createElement('figcaption');
      caption.textContent = label;
      card.append(preview, caption);
      grid.append(card);
      cards.push({ c: canvas.getContext('2d'), render });
    }
    section.append(header, grid);
    frame.append(section);
  }

  const LIGHT = {
    day: ['#344b3c', '#00000000'],
    night: ['#283947', '#15133758'],
    blood: ['#4a3742', '#73193842'],
  };
  const lighting = document.querySelector('#lighting');
  const facing = document.querySelector('#facing');
  const action = document.querySelector('#action');
  const motion = document.querySelector('#motion');
  let frameId = 0;
  function paint(c, render, now) {
    const [background, overlay] = LIGHT[lighting.value];
    const angle = facing.value === 'left' ? Math.PI : 0;
    c.fillStyle = background;
    c.fillRect(0, 0, 160, 112);
    art.rect(c, 0, 93, 160, 19, '#0c1b1c34');
    render(c, now / 1000 || 0.16, angle, action.value, motion.checked);
    c.fillStyle = overlay;
    c.fillRect(0, 0, 160, 112);
  }
  function draw(now = 0) {
    if (detail.open) paint(detailContext, focused, now);
    else for (const { c, render } of cards) paint(c, render, now);
    frameId = motion.checked ? requestAnimationFrame(draw) : 0;
  }
  function refresh() {
    cancelAnimationFrame(frameId);
    draw();
  }
  for (const control of [lighting, facing, action, motion]) control.addEventListener('change', refresh);
  detail.addEventListener('close', refresh);
  draw();
})();
