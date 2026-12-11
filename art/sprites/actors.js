(function (root) {
  'use strict';

  const { rect, sprite } = root.LastStandRealmArt;
  const clamp01 = value => Math.max(0, Math.min(1, value));

  const RESIDENT = [
    '....KKKKK.....',
    '...KLLLLLK....',
    '..KLLLLLLLK...',
    '..KLLSSLLLK...',
    '..KLSSSSSLK...',
    '..KLSSDSSK....',
    '...KSSSSSK....',
    '....KSSSK.....',
    '....KGGGK.....',
    '...KHGGHHK....',
    '...KHAAHHSK...',
    '...KBBAHHSK...',
    '....KBAAHK....',
    '....KBBABK....',
    '....KBBJBK....',
    '....KK.KK.....',
    '....K...K.....',
  ];
  const MERCHANT = [
    '......KKKKK........',
    '....KKLLLLLKK......',
    '...KLLLLALLLLK.....',
    '...KLALLLALLLK.....',
    '...KGGGGGGGGK......',
    '....KSSSSSSK.......',
    '....KSDDSSSK.......',
    '.....KSSSSK........',
    '...KKGGAGGGKK......',
    '..KHGGHBBHGGHK.....',
    '.KAHHHHBBHHHHAK....',
    '.KAHHABBBBAHHSK....',
    '.KAHHHBGBBHHHSK....',
    '.KAHHHBBGBHHHAK....',
    '..KAHHBBBBHHAK.....',
    '..KGGGGGGGGGGK.....',
    '...KJJKKKJJK.......',
    '...KKK...KKK.......',
  ];
  const BUILDER = [
    '.....KKKKKK.....',
    '....KLLLLLLK....',
    '...KLLLLALLLK...',
    '...KGGGGGGGGK...',
    '....KSSSSSK.....',
    '....KSDDSSK.....',
    '.....KSSSK......',
    '...KKHAAHHKK....',
    '..KHHABBAHHHK...',
    '.KSHHABBAHHHSK..',
    '.KSHHABBHHHHSK..',
    '..KHHBBGBHHHK...',
    '...KBBBBBBK.....',
    '...KBBHHBBK.....',
    '...KJJKJJJK.....',
    '...KKK.KKK......',
  ];
  const MASTER_BUILDER = [
    '......KKKKK.......',
    '.....KLLALLK......',
    '....KLLLALLLK.....',
    '...KLLLLALLLLK....',
    '...KGGGGGGGGGK....',
    '....KHSSSSSHK.....',
    '....KHSDDSSHK.....',
    '.....KASSSAK......',
    '...KKGGAAAGGKK....',
    '..KLLAHHHHHALLK...',
    '..KHLHABAHAHLHK...',
    '.KSHHHABAHAHHHSK..',
    '.KSHHHABBBAHHHSK..',
    '..KHHGBBBBGHHK....',
    '...KHHBBBBHHK.....',
    '...KGGGGGGGGK.....',
    '...KJJK..KJJK.....',
    '...KKK....KKK.....',
  ];
  const FARMER = [
    '..................',
    '.....KKKKKK.......',
    '....KLLLLLLK......',
    '..KKLLALLALLKK....',
    '.KGGGGGGGGGGGGK...',
    'KLLLLLLLLLLLLLLK..',
    '.KKKKKSSSSKKKKK...',
    '.....KSDDSK.......',
    '......KSSK........',
    '....KKAHHKK.......',
    '...KHHHBAHHK......',
    '..KSHHBBAHHSK.....',
    '..KSHHABAHHSK.....',
    '...KHHBBBAHK......',
    '...KBBHHBBBK......',
    '....KJJKKJK.......',
    '....KKK.KKK.......',
  ];
  const KING = [
    '....G.G.G.....', '....GGGGG.....', '...KGGDGGK....', '...KSSSSSK....', '....KSDDSK....',
    '.....KSSK.....', '....KHHHKK....', '...KHHBBHHK...', '..KHHBBBAHHK..', '..KHHBBGAHHK..',
    '..KHHBBAAHHK..', '..KHHBBBAHHK..', '.KHHBBBBAAHK..', '.KHHBBBBBAAK..', '..KKJKJKKKK...',
    '....KK.KK.....'
  ];
  const NIGHTWATCHER = [
    '.......K..........',
    '......KLK...K.....',
    '...K.KLLLK.KHK....',
    '..KDKLLHLLKHHK....',
    '..KLLKDDDHLKK.....',
    '...KLLGGGLLK......',
    '...KHDKKKDHKK.....',
    '...KHLBBBLHK.K....',
    '..KHHABBBAHHKHK...',
    '..KHHAHHAAHHHKK...',
    '..KSHABBBAAKHDK...',
    '...KHHAAHHK.KSK...',
    '....KBAABK..KK....',
    '...KHBBABHK.......',
    '...KHHKHKKK.......',
    '...KJKKKJK........',
    '...KJ...KJ........',
    '...KK...KK........',
  ];
  const WHELP = [
    '....KKKK....',
    '..KKLLLLKK..',
    '.KLLLHHLLLK.',
    '.KLHHDDHHLK.',
    'KHHHGGHHHHHK',
    'KKHHBBHHKKK.',
    '..KHAAAHK...',
    '..KHBBHK....',
    '...KJKJK....',
    '...KK.KK....',
  ];
  const DASHER = [
    '........K.......', '...K...KDK......', '..KDKKKDLK......', '..KLLLDDDLK.....',
    '...KLSLGDK......', '..KKDDLLK.......', '.KDDDHHKK.......', 'KDDHHAABHK......',
    '..KHAAABHHKK....', '...KBBBAABDDK...', '....KBAAK.KKK...', '...KBAAK........',
    '..KHKKKK........', '.KJGK..KJJ......', 'KKKK....KKK.....'
  ];
  const BRUTE = [
    '......KKKK......', '....KKLLLLKK....', '...KLLHHHHLLK...', '.KKLHHHLLHHHLKK.',
    'KLLHHHDLLDHHHLLK', 'KLAHHHLLLLHHHALK', 'KLAAHHHHHHAAALK.', 'KLAAABBBBAAAALK.',
    'KLLABBABBAAALLK.', 'KKHHHBBBHAAHHKK.', '.KJHHAAAAHHHJK..', '..KJKKAAKKHJK...',
    '...KJKKKKKJK....', '...KJJKKKJJK....', '..KKKKK.KKKKK...'
  ];
  const PRIEST = [
    '.......G........', '......GLG.......', '.....KLGGK......', '....KKLGLKK.....',
    '....KLKGKLK.....', '....KLKKKLK.G...', '...KHHAAAHHKG...', '..KHHAAHAAHHKG..',
    '..KHHAAGAAHHKG..', '...KHAAGAAHK.G..', '...KHABABAHK.G..', '..KHHBBBBBHHKG..',
    '..KHHBBBBBHHK...', '.KHHBBBBBBBHHK..', '..KKKKKKKKKKK...'
  ];
  const ARCHER = [
    '.....KKKKK......', '....KLLLLLK.....', '...KLLHHHLLK....', '...KLSSSSHLK....',
    '...KLSDSHK......', '....KSSSK....K..', '..KKHHAAHK..KGK.', '.KHHHAAAHK.KG.K.',
    'KHHHBBAAKSKGGGK.', 'KKHHBBABHKK.G.K.', '...KBBABAK..G.K.', '...KHBBBKK...K..',
    '...KJJJK........', '...KJKKJK.......', '..KKKKKKKK......'
  ];
  const RANGER = [
    '.......G.K......', '.....KGGK.......', '....KLLLLK......', '...KLLAHHLK.....',
    '...KLSSDHHLK....', '..KKKSSSKKK..G..', '.KHHHAAAHHK.KGK.',
    'KHHHABABAHKKG.K.', 'KHHHBBABAKSKGGK.', '.KHHBAAABKK.G.K.',
    '.KHHBBAABK..G.K.', '..KHBBBBHK...K..', '..KHJJKJK.......',
    '..KKJKKJJK......', '.KKKKKKKKKK.....'
  ];
  const WARRIOR = [
    '.....KKKK.......', '....KLLLLK......', '...KLLLLLLK.....', '...KHHDHHLK.....',
    '....KLSSLK......', '...KHHAAHK....G.', '..KKHHAAHKK..GL.',
    '.KLLLKAAHLK..G..', 'KLLALAKABKK.G...',
    'KLLAHALKBBKKG...', '.KLLAHKBBHK.G...', '..KLAKBBKK......',
    '...KKJJK........', '...KJKJJK.......', '..KKKKKKKK......'
  ];
  const KNIGHT = [
    '......G.G.......', '.....KGGGK......', '....KLLLLLK.....', '....KLGLLLK.....',
    '....KHDHDHK.....', '....KLLLLLK...G.', '..KKHHHAAHKK.GL.',
    '.KGGGKAAAHHK.G..', 'KGLALGKABHHKGL..', 'KGAAAGKBBHKGL...',
    'KGLALGKBBBKG....', '.KGGGKBBAKK.....', '..KHKBBHHK......',
    '..KKJJJKJK......', '.KKKKKKKKKK.....'
  ];
  const PIGMENT = {
    player: ['#211929', '#ac8071', '#f0c69c', '#46314a', '#645193', '#4b3575', '#b198cb', '#392944', '#ffdb81'],
    resident: ['#2d2726', '#a97960', '#e4ac84', '#603e31', '#7a6153', '#6f5752', '#a38972', '#42363c', '#d6c8ab'],
    archer: ['#202822', '#91a36a', '#e5ba8c', '#413237', '#4f653e', '#687d49', '#a3a161', '#35352a', '#e0c388'],
    builder: ['#302724', '#de9e46', '#eab486', '#5f412f', '#74504a', '#a56b44', '#cca16c', '#63473b', '#8d643a'],
    masterBuilder: ['#222d34', '#c6d5ce', '#d3a586', '#4c4250', '#3d6268', '#596568', '#79a2a8', '#394950', '#e5cd94'],
    farmer: ['#37362a', '#e5c36f', '#e8b48a', '#634734', '#607449', '#76664e', '#96a458', '#554739', '#ad8346'],
    chaplain: ['#35273c', '#a57962', '#edc4a5', '#5e4257', '#bdad8e', '#75658d', '#e0cfac', '#544769', '#efce82'],
    elder: ['#2e3540', '#ae8363', '#edcbb2', '#5e4945', '#d0c19b', '#52716e', '#f5e1af', '#485753', '#ffe1a0'],
    warrior: ['#212630', '#aeb8bd', '#dcb992', '#49393f', '#6c7585', '#873c45', '#b76160', '#3d4450', '#edb77b'],
    merchant: ['#32242f', '#98556e', '#e4b192', '#623b42', '#733f60', '#9a5b63', '#c48690', '#523747', '#e5b974'],
    grunt: ['#192722', '#758b69', '#b1a681', '#624e3a', '#454d3f', '#343d33', '#62674b', '#494539', '#ffbf69'],
    whelp: ['#263529', '#819e55', '#c6bb73', '#756750', '#536f40', '#3c593f', '#798656', '#3b5138', '#d6e98e'],
    priest: ['#2a2034', '#9baed1', '#b6a2b6', '#e1c4eb', '#66517c', '#514465', '#978cbc', '#403954', '#95edc6'],
    seeder: ['#243026', '#8b9e68', '#bcc583', '#cde594', '#536e4b', '#657a45', '#abc66f', '#3e5242', '#c8e989'],
    ash: ['#292835', '#959197', '#c2b3a1', '#675369', '#77727d', '#4a4956', '#aaa1a4', '#464351', '#cdd2c0'],
    coffin: ['#302629', '#8d7974', '#bba38c', '#5e453c', '#68534a', '#534449', '#a08166', '#3f353a', '#b7a478'],
    ranger: ['#202b2d', '#a0bdb2', '#f0c79a', '#4c3c42', '#436a63', '#4e7163', '#83a994', '#33484a', '#ecd38a'],
    knight: ['#242737', '#c3d1ce', '#e6c891', '#58405b', '#667488', '#663a56', '#aa899a', '#41475d', '#e8c47b']
  };
  const SHAPES = {
    resident: RESIDENT, merchant: MERCHANT, builder: BUILDER, masterBuilder: MASTER_BUILDER, farmer: FARMER,
    player: KING, chaplain: PRIEST, elder: PRIEST, archer: ARCHER, ranger: RANGER, warrior: WARRIOR, knight: KNIGHT,
    grunt: NIGHTWATCHER, priest: PRIEST, seeder: BRUTE, whelp: WHELP, ash: DASHER, coffin: BRUTE };
  const SPECIALTY_PIGMENT = {
    hunter: ['#1b2c25', '#819b62', '#e7bd8e', '#383f30', '#395a36', '#557537', '#99b25f', '#2c4632', '#efd794'],
    scatter: ['#2d2524', '#c9a475', '#e6ae83', '#5c4639', '#864f3b', '#685a51', '#d2a36c', '#4c3c37', '#f4d3a0'],
    shield: ['#26272f', '#b3bdc2', '#e2b28d', '#513a43', '#596d80', '#455888', '#a3b6c7', '#42495b', '#f0ce95'],
    assassin: ['#231f2b', '#6d536d', '#cda382', '#4f304c', '#3b3346', '#52354f', '#997486', '#36303e', '#d6aaad'],
    darkMage: ['#221937', '#ae82d3', '#d2a0aa', '#47275b', '#453369', '#2e2449', '#9065ae', '#322146', '#da9dff'],
    ward: ['#384034', '#c4ab88', '#efc8a0', '#566750', '#c9c5a0', '#688066', '#a7c499', '#56614c', '#eee89d']
  };
  const makeInk = palette => Object.fromEntries(Array.from('KLSDHBAJG', (symbol, i) => [symbol, palette[i]]));
  const INKS = Object.fromEntries(Object.entries(PIGMENT).map(([name, palette]) =>
    [name, makeInk(palette)]));
  const SPECIALTY_INK = Object.fromEntries(Object.entries(SPECIALTY_PIGMENT).map(([name, palette]) => [name, makeInk(palette)]));

  const TORSOS = Object.fromEntries(Object.keys(INKS).map(form => {
    const rows = SHAPES[form].slice(0, -2);
    const inset = ['priest', 'chaplain', 'elder', 'archer', 'ranger', 'warrior', 'knight'].includes(form) ? 12 : 0;
    return [form, inset ? rows.map(row => row.slice(0, inset).padEnd(row.length, '.')) : rows];
  }));

  const UPGRADES = { archer: 'ranger', warrior: 'knight', builder: 'masterBuilder', chaplain: 'elder' };

  function pose(entity, clock) {
    if (entity.hurtUntil > clock) return 'hurt';
    if (entity.pounce || entity.clubStrike || entity.wallCharge > 0 || entity.rooting > 0) return 'charge';
    if (entity.motion?.until > clock) return entity.motion.kind;
    return entity.walking ? 'walk' : entity.carrying ? 'carry' : 'idle';
  }

  function stroke(c, x1, y1, x2, y2, color, width = 2) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 2));
    const size = Math.max(2, width);
    for (let i = 0; i <= steps; i++) {
      const x = 2 * Math.round((x1 + (x2 - x1) * i / steps) / 2);
      const y = 2 * Math.round((y1 + (y2 - y1) * i / steps) / 2);
      rect(c, x - Math.floor(size / 2), y - Math.floor(size / 2), size, size, color);
    }
  }

  function rune(c, x, y, clock, color) {
    const radius = 5 + Math.round(Math.sin(clock * 7));
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) rect(c, x + dx * radius, y + dy * radius, 2, 2, color);
    rect(c, x - 1, y - 1, 3, 3, '#f6e4cd');
  }

  function handTool(c, form, working, gait, progress, outline) {
    const hoe = form === 'farmer', master = form === 'masterBuilder';
    const length = hoe ? 23 : master ? 21 : 17;
    const frames = hoe ? [0.34, 0.1, -0.45, -0.26, 0.77, 1.55, 1.18, 0.4]
      : [0.45, 0.05, -0.61, -0.61, 0.95, 1.54, 1.16, 0.45];
    const angle = working ? frames[Math.min(7, Math.floor(progress * 8))] : frames[0] + gait * 0.07;
    const x = 8, y = hoe ? -10 : -12;
    const tipX = x + Math.sin(angle) * length, tipY = y - Math.cos(angle) * length;
    const edgeX = Math.cos(angle), edgeY = Math.sin(angle);
    stroke(c, x, y, tipX, tipY, '#332c2a', 4);
    stroke(c, x, y, tipX, tipY, '#bd9867', 2);
    if (hoe) {
      stroke(c, tipX, tipY, tipX + edgeX * 8, tipY + edgeY * 8, '#c7c8ab', 3);
    } else {
      const w = master ? 7 : 5;
      stroke(c, tipX - edgeX * w, tipY - edgeY * w, tipX + edgeX * w, tipY + edgeY * w, outline, 8);
      stroke(c, tipX - edgeX * w, tipY - edgeY * w, tipX + edgeX * w, tipY + edgeY * w, master ? '#9cbdbd' : '#c19771', 4);
    }

    if (working && progress > 0.58 && progress < 0.75) {
      rect(c, tipX + 4, tipY - 3, 2, 2, hoe ? '#aa7d4d' : '#e7be80');
      rect(c, tipX + 8, tipY - 6, 2, 1, '#b18d65');
    }
  }

  function drawGear(c, form, state, time, gait, ink, unit, progress, entity) {
    const { specialty } = entity;
    const reach = state === 'slash' || state === 'cast' || state === 'bless' ? 7 : state === 'equip' ? 2 : 0;
    const moving = state === 'walk' ? gait * 2 : 0;
    if (['player', 'priest', 'chaplain', 'elder'].includes(form)) {
      const raised = state === 'cast' || state === 'bless' || state === 'charge';
      const x = 13 + reach, y = -22 - (raised ? 13 : 0) + moving;
      const glint = form === 'player' ? '#e3caff' : '#b3ffd2';
      stroke(c, x - 4, y + 20, x + 2, y, '#292532', 5);
      stroke(c, x - 4, y + 19, x + 2, y, '#a38462', 2);
      rect(c, x - 2, y - 4, 8, 6, glint);
      rect(c, x + 1, y - 6, 3, 2, '#fff3d2');
      if (raised) rune(c, x + 5, y - 8, time, glint);
      return;
    }
    if (form === 'ash') {
      const y = state === 'cast' ? -34 : -17;
      rect(c, 13, y - 4, 9, 13, '#3e3541');
      rect(c, 14, y - 1, 7, 8, '#9a858b');
      rect(c, 15, y - 5, 5, 4, '#cab191');
      return;
    }
    if (form === 'coffin') {
      if (!(entity.cover?.hp > 0)) root.LastStandRealmArt.coffin(c, { x: -15, y: 2 });
      return;
    }
    if (form === 'builder' || form === 'masterBuilder') {
      handTool(c, form, state === 'build', gait, progress, ink.K);
      return;
    }
    if (form === 'farmer') {
      rect(c, -17, -19, 10, 10, '#553b2d');
      rect(c, -16, -17, 8, 7, '#b28851');
      rect(c, -16, -17, 8, 2, '#d8b171');
      rect(c, -14, -14, 2, 3, '#d8b171');
      handTool(c, form, state === 'farm', gait, progress, ink.K);
      return;
    }
    if (form === 'archer' || form === 'ranger') {
      const drawing = state === 'draw';
      const phase = drawing ? Math.min(3, Math.floor(progress * 4)) : 0;
      const x = drawing ? [15, 17, 19, 18][phase] : 13, y = drawing ? -22 : -18 + moving;
      if (specialty === 'scatter') {
        rect(c, x - 9, y - 1, 20, 3, '#a57453');
        stroke(c, x + 4, y - 8, x + 9, y, '#c2b5b0', 3);
        stroke(c, x + 9, y, x + 4, y + 8, '#c2b5b0', 3);
        stroke(c, x + 5, y - 8, x + 5, y + 8, '#e8c88c', 1);
        return;
      }
      stroke(c, x - 4, y - 10, x + 2, y - 4, ink.G, 2);
      stroke(c, x + 2, y - 4, x + 2, y + 4, ink.G, 2);
      stroke(c, x + 2, y + 4, x - 4, y + 10, ink.G, 2);
      const notch = x - (drawing ? [5, 8, 11, 5][phase] : 4);
      stroke(c, x - 4, y - 10, notch, y, '#baae91', 1);
      stroke(c, notch, y, x - 4, y + 10, '#baae91', 1);
      if (drawing) {
        stroke(c, x - 8, y, x + 11, y, '#eee1ac', 1);
        rect(c, x + 8, y - 1, 4, 3, '#e4ddd0');
      }
      return;
    }
    if (form === 'warrior' || form === 'knight') {
      const attacking = state === 'slash';
      const wrist = 12 + reach, y = -17 + moving;
      stroke(c, wrist - 3, y + 6, wrist, y, '#94694f', 3);
      const blade = specialty === 'assassin' ? 9 : 16;
      const angle = attacking ? [-1.8, -1.05, -0.25, 0.26][Math.min(3, Math.floor(progress * 4))] : -1.38;
      stroke(c, wrist, y, wrist + Math.cos(angle) * blade, y + Math.sin(angle) * blade, '#c9d1c5', 3);
      rect(c, wrist - 4, y, 8, 2, '#d19e68');
      if (attacking && progress > 0.48 && progress < 0.8) stroke(c, wrist + blade - 6, y - 11, wrist + blade + 3, y - 7, '#fff0be80', 2);
      if (specialty === 'shield') {
        rect(c, -19, -26, 14, 20, '#323648');
        rect(c, -17, -24, 10, 14, '#879dac');
        rect(c, -13, -22, 2, 11, '#edd29f');
        rect(c, -17, -20, 10, 2, '#edd29f');
      }
      return;
    }
    if (form === 'merchant') {
      const x = 15 + moving, y = state === 'equip' ? -19 : -12;
      rect(c, x, y - 5, 8, 6, '#6b4336');
      rect(c, x + 2, y - 5, 4, 2, '#e0b675');
      rect(c, x - 4, y - 1, 17, 10, '#44302e');
      rect(c, x - 3, y, 15, 7, '#936548');
      rect(c, x - 3, y, 15, 2, '#c69659');
      rect(c, x, y, 2, 8, '#d9af6d');
      rect(c, x + 8, y, 2, 8, '#d9af6d');
      rect(c, x + 3, y + 3, 4, 3, '#f3ce81');
      return;
    }
    if (form === 'resident') {
      const x = -10 - moving, y = state === 'equip' ? -18 : -13;
      rect(c, x, y - 4, 3, 4, '#ab9473');
      rect(c, x - 4, y, 9, 7, '#4a3c35');
      rect(c, x - 3, y + 1, 7, 5, '#c0a88a');
      rect(c, x - 2, y + 2, 5, 1, '#e3cfaa');
      return;
    }
    if (state === 'slash' || state === 'charge' || state === 'dash') {
      stroke(c, 7, -12, unit * 7 + reach, -14 - Math.sin(progress * Math.PI) * 3, ink.H, 4);
      for (let n = 0; n < 3; n++) rect(c, unit * 7 + reach + n * 2, -16 + n * 2, 3, 1, ink.G);
    }
  }

  const RESIDENT_UNIT = 2.15;

  function residentBounds(person) {
    const kind = person.merchant ? 'merchant' : person.role === 'priest' ? 'chaplain' : person.role;
    const form = (person.tier && UPGRADES[kind]) || kind;
    const rows = TORSOS[form] || TORSOS.resident;
    return { width: RESIDENT_UNIT * rows[0].length, height: RESIDENT_UNIT * (rows.length + 2) };
  }

  const BREAKER_BODY = [
    '.........oo...........', '........ohhooo........', '.......ohhhsso........', '......oohhehsooo......',
    '...ooooshhssho........', '..osssssshhhsoo.......', '.odhhhhsshhsohoo......', 'odshhhhhhhssshohoo....',
    'odssshhhhssssssssdo...', 'oddsosssshhhssssdso...', '.odooshhhhhhsssddo....', '..oooshhhssssddoo.....',
    '....ogcooooocgooo.....', '....oggggggggggo......', '.....oddgggddoo.......'
  ];
  const BREAKER_STONE = ['..ooo...', '.oshsso.', 'oohshhho', 'odssshho', 'odsscsso', '.ossso..', '..ooo...'];
  const BREAKER_INK = { o: '#2e2729', d: '#66514a', s: '#8c7054', h: '#ba9567', e: '#ffe288', g: '#4a4b55', c: '#8eae9d' };

  const HOUND_BODY = [
    '................o.......', '...............omoo.....', '......oo......omhhhoo...', '....oomhoooooomhheeho...',
    '...omhhmmhhhhhmmmhmhooo.', '..odmmmmmmmmmmmmdmmhhho.', '..odmmmdmmmmmdddodoooo..', '..oooddodddooddoo.......',
    '....ooo.oooo..oo........'
  ];
  const HOUND_TAIL = ['.oo.....', 'omho....', '.omoo...', '..omhho.', '....ooo.'];
  const HOUND_INK = { o: '#23242e', d: '#3e3d4b', m: '#626679', h: '#9ba0ad', e: '#e3bc87' };

  // ---- the night bat: a small flier drawn well above its shadow, wings beating in four frames ----
  const BAT_BODY = ['.o...o.', '.oo.oo.', 'ommmmmo', 'omemeho', '.ommmo.', '.odmdo.', '..odo..'];
  const BAT_WINGS = [
    // raised
    ['oo........', 'ohoo......', '.omhoo....', '..odwmoo..', '...odwwmoo', '....oodwdo', '.......ooo'],
    // level
    ['ooooooooo.', 'ohmmmmmmmo', '.odwwdwwdo', '..odo.odoo', '...o...o..'],
    // lowered
    ['.......ooo', '....oodmmo', '..oodwwdo.', '.odwwdoo..', 'odwdoo....', 'ooo.......']
  ];
  const BAT_WING_Y = [-6, -2, -1];
  const BAT_INK = { o: '#1d1823', d: '#352a3f', m: '#584767', h: '#8c76a0', w: '#45344f', e: '#ff6a55' };

  function bat(c, p, entity, state, clock) {
    const ink = entity.threatTier ? { ...BAT_INK, e: entity.threatTier === 2 ? '#ffd27a' : '#ff9a52' } : BAT_INK;
    const seed = (entity.id || 0) * 0.37;
    const frame = [0, 1, 2, 1][Math.floor(clock * 11 + seed * 4) % 4];
    // cruising altitude with a slow bob; it swoops down to strike
    const dive = state === 'slash' ? 12 : state === 'hurt' ? 4 : 0;
    const lift = 34 + Math.round(Math.sin(clock * 4.6 + seed * 6) * 3) - dive;
    const u = 2, wings = BAT_WINGS[frame], span = wings[0].length * u, half = 3.5 * u;
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y - lift));
    sprite(c, wings, -half - span + u, BAT_WING_Y[frame] * u, u, ink);
    sprite(c, wings, half - u, BAT_WING_Y[frame] * u, u, ink, true);
    sprite(c, BAT_BODY, -half, -3 * u, u, ink);
    c.restore();
    enemyBadge(c, { x: p.x, y: p.y - lift }, entity, 14);
  }

  function enemyBadge(c, p, entity, height) {
    if (entity.threatTier) rect(c, p.x - 4, p.y - height - 3, 8, 2, entity.threatTier === 2 ? '#f5c88a' : '#c67d77');
    if (entity.maxHp && entity.hp < entity.maxHp) {
      rect(c, p.x - 16, p.y - height - 10, 32, 3, '#34222e');
      rect(c, p.x - 16, p.y - height - 10, 32 * clamp01(entity.hp / entity.maxHp), 3, '#dc726b');
    }
  }

  function breaker(c, p, entity, state, step, progress) {
    const ink = entity.threatTier ? { ...BREAKER_INK, c: entity.threatTier === 2 ? '#e4b889' : '#b4d4bc' } : BREAKER_INK;
    const gait = entity.walking ? step : 0;
    const lift = Math.round(Math.abs(gait) * 3), offset = Math.round(gait * 4);
    const rules = root.LastStandThreats?.BREAKER;
    const warmup = rules && entity.clubStrike ? 1 - entity.clubStrike.left / rules.strikeWindup :
      rules && entity.wallCharge ? entity.wallCharge / rules.wallWindup : progress;
    const attack = state === 'slash';
    const swing = state === 'charge' ? -0.75 - clamp01(warmup) * 1.9 : attack ? -2.65 + Math.min(1, progress * 2.1) * 3.1 : 0.45;
    const lean = state === 'hurt' ? -4 : attack ? 4 : 0;
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y));
    if (Math.cos(entity.angle || 0) < 0) c.scale(-1, 1);
    for (const side of [-1, 1]) {
      const x = side === -1 ? -17 - offset : 1 + offset, y = -16 - (side * gait > 0 ? lift : 0);
      rect(c, x, y, 16, 16, ink.o);
      rect(c, x + 2, y, 12, 12, side === -1 ? ink.d : ink.s);
      rect(c, x - 1, y + 10, 18, 6, ink.o);
      rect(c, x + 1, y + 11, 13, 3, ink.d);
    }
    c.translate(lean, -Math.round(lift / 2));
    sprite(c, BREAKER_BODY, -34, -56, 3.1, ink);
    const handX = 10 + Math.cos(swing) * 16, handY = -31 + Math.sin(swing) * 16;
    const clubX = handX + Math.cos(swing + 0.48) * 17, clubY = handY + Math.sin(swing + 0.48) * 17;
    stroke(c, 8, -34, handX, handY, ink.o, 13);
    stroke(c, 8, -35, handX - 2, handY - 1, ink.s, 9);
    stroke(c, handX - Math.cos(swing + 0.48) * 7, handY - Math.sin(swing + 0.48) * 7, clubX, clubY, '#4d3734', 5);
    stroke(c, handX, handY, clubX, clubY, '#977650', 2);
    rect(c, handX - 4, handY - 4, 8, 7, ink.h);
    sprite(c, BREAKER_STONE, clubX - 10, clubY - 9, 2.5, ink);
    if (attack && progress < 0.55) {
      for (const [x, y] of [[22, -12], [27, -8], [33, -13]]) rect(c, x, y, 3, 2, '#e8ba7f');
    }
    c.restore();
    enemyBadge(c, p, entity, 68);
  }

  function hound(c, p, entity, state, step, progress) {
    const ink = entity.threatTier ? { ...HOUND_INK, e: entity.threatTier === 2 ? '#f6a67e' : '#e6db9e' } : HOUND_INK;
    const running = state === 'walk', leap = state === 'dash', low = state === 'charge' || state === 'dodge';
    const bob = leap ? -Math.round(Math.sin(progress * Math.PI) * 7) : low ? 3 : running ? -Math.round(Math.abs(step) * 2) : 0;
    const sway = running ? step : leap ? 1 : state === 'slash' ? 0.45 : 0;
    const lean = leap ? 8 : state === 'dodge' ? -Math.round(Math.sin(progress * Math.PI) * 8) : state === 'hurt' ? -4 : state === 'slash' ? 4 : 0;
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y));
    if (Math.cos(entity.angle || 0) < 0) c.scale(-1, 1);
    c.translate(lean, bob);
    sprite(c, HOUND_TAIL, -31, -24 + Math.round(sway * 2), 1.8, ink);
    for (const far of [true, false]) for (const front of [false, true]) {
      const x = (front ? 12 : -13) + (far ? 4 : 0), dx = Math.round(sway * (front === far ? -5 : 5));
      const footY = leap ? -4 : running && dx < 0 ? -3 : 0;
      stroke(c, x, -12, x + (front ? 3 : -4), -6, ink.o, 6);
      stroke(c, x + (front ? 3 : -4), -6, x + dx, footY, far ? ink.d : ink.m, 4);
      rect(c, x + dx - 1, footY - 1, 5, 3, ink.o);
    }
    sprite(c, HOUND_BODY, -25, -29, 2.15, ink);
    if (state === 'dodge' || leap) {
      for (const [x, y, w] of [[-31, -11, 9], [-39, -16, 12], [-31, -22, 6]]) rect(c, x, y, w, 2, '#b0b6c788');
    }
    c.restore();
    enemyBadge(c, p, entity, 35);
  }

  function actor(c, p, entity, kind, clock) {
    const state = pose(entity, clock);
    if (kind === 'boss') return root.LastStandRealmArt.boss(c, p, entity, clock, state);
    const form = kind === 'enemy' ? (SHAPES[entity.kind] ? entity.kind : 'whelp')
      : (entity.tier ? UPGRADES[kind] : null) || kind;
    const unit = form === 'priest' ? 2.55
      : kind === 'player' ? 2.5 : form === 'whelp' ? 1.65 : form === 'grunt' ? 2.2 : RESIDENT_UNIT;
    const rows = TORSOS[form] || TORSOS.resident;
    const ink = SPECIALTY_INK[entity.specialty] || INKS[form] || INKS.resident;
    const frame = Math.floor((entity.stride || 0) * 0.55) % 8;
    const step = [0, 0.55, 1, 0.55, 0, -0.55, -1, -0.55][frame];
    const motion = entity.motion;
    const start = motion?.starts ?? clock;
    const progress = motion ? clamp01((clock - start) / Math.max(0.01, motion.until - start)) : 0;
    if (kind === 'enemy' && entity.kind === 'bat') return bat(c, p, entity, state, clock);
    if (kind === 'enemy' && root.LastStandRealmArt.monster?.(c, p, entity, clock, state, step, progress)) return;
    if (kind === 'enemy' && entity.kind === 'breaker') return breaker(c, p, entity, state, step, progress);
    if (kind === 'enemy' && entity.kind === 'scout') return hound(c, p, entity, state, step, progress);
    const gait = state === 'walk' || (entity.walking && state !== 'hurt') ? step : 0;
    const lean = state === 'hurt' ? -5 : state === 'dash' ? 7 : state === 'slash' ? 4 : 0;
    const crouch = state === 'charge' ? 3 : 0;
    const bob = state === 'walk' ? Math.round(Math.abs(gait) * 1.5) : 0;
    const flip = Math.cos(entity.angle || 0) < 0;
    const height = unit * (rows.length + 2);
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y));
    if (flip) c.scale(-1, 1);
    if (kind === 'player' && entity.invuln > 0) c.globalAlpha *= 0.84;
    const leg = Math.round(gait * 4);
    const lift = Math.round(Math.abs(gait) * 4);
    if (entity.mounted) {
      rect(c, 1, -9, 10, 7, ink.K);
      rect(c, 3, -8, 6, 5, ink.H);
      rect(c, 5, -4, 6, 8, ink.K);
      rect(c, 7, -4, 2, 6, ink.J);
      rect(c, 5, 2, 9, 4, ink.K);
      rect(c, 6, 3, 7, 2, ink.H);
      rect(c, 5, 6, 9, 2, '#ba946d');
    } else {
      for (const side of [-1, 1]) {
        const x = side * unit * 1.5 + side * leg;
        const y = (-side * gait > 0 ? -lift : 0) - unit * 2;
        rect(c, x - unit, y, unit * 2, unit * 3, ink.K);
        rect(c, x - unit * 0.6, y, unit, unit * 2.4, ink.J);
        rect(c, x - unit, y + unit * 2, unit * 2.5, unit, ink.H);
      }
    }
    c.translate(lean, -bob + crouch);
    sprite(c, rows, -unit * rows[0].length / 2, -height, unit, ink);
    drawGear(c, form, state, clock, gait, ink, unit, progress, entity);
    if (state === 'hurt') {
      rect(c, -9, -height - 4, 3, 2, '#ffd2ad');
      rect(c, -14, -height + 1, 2, 3, '#e89c87');
    }
    if (form !== 'farmer' && (state === 'carry' || entity.carrying)) {
      rect(c, -8, -18, 10, 8, '#8c603e');
      rect(c, -7, -20, 8, 3, '#e9b96e');
      rect(c, -6, -16, 3, 3, '#ffda86');
    }
    if (state === 'charge' && form === 'seeder') rune(c, 0, -height + unit * 3, clock, '#befe83');
    c.restore();
    if (entity.threatTier) rect(c, p.x - 4, p.y - height - 3, 8, 2, entity.threatTier === 2 ? '#f5c88a' : '#c67d77');
    if (entity.tier) rect(c, p.x - 2, p.y - height - 6, 4, 3, '#efd486');
    if (entity.maxHp && kind !== 'player' && entity.hp < entity.maxHp) {
      rect(c, p.x - 15, p.y - height - 13, 30, 3, '#34222e');
      rect(c, p.x - 15, p.y - height - 13, 30 * Math.max(0, entity.hp) / entity.maxHp, 3, '#dc726b');
    }
  }

  const EARTH_CORE = [
    '.....ddd.....', '....dsssd....', '....dsfsd....', '.....ddd.....',
    '...ddgssddd..', '..dsgsssssgd.', '..dssdsdsssd.', '..dssdfdsssd.',
    '...dsdfdssd..', '...dddssddd..', '....dsssd....', '.....ddd.....'
  ];
  const EARTH_INK = { d: '#383e42', s: '#858576', f: '#dceca9', g: '#78a169' };

  function earthSpirit(c, p, spirit, clock) {
    const step = spirit.walking ? Math.round(Math.sin((spirit.stride || 0) * 0.18) * 3) : 0;
    const swing = spirit.motion?.until > clock && spirit.motion.kind === 'slash';
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y));
    c.scale(Math.cos(spirit.angle) < 0 ? -1 : 1, 1);
    for (const side of [-1, 1]) {
      const x = side === -1 ? -14 : 3, lift = Math.max(0, step * side);
      rect(c, x, -20 - lift, 12, 20, '#383e42');
      rect(c, x + 2, -18 - lift, 8, 13, '#73776d');
      rect(c, x - 1, -5 - lift, 14, 5, '#575e56');
      const arm = side === -1 ? -23 : swing ? 19 : 13, y = side === 1 && swing ? -37 : -26 + side * step;
      rect(c, arm + 2, y - 4, 13, 20, '#383e42');
      rect(c, arm + 3, y - 1, 10, 12, '#8a8b7c');
      rect(c, arm, y + 8, 14, 10, '#4d5752');
      rect(c, arm + 2, y + 9, 9, 5, '#969887');
      rect(c, arm + 4, y, 6, 3, '#89a571');
    }
    sprite(c, EARTH_CORE, -13, -40 - Math.abs(step), 2, EARTH_INK);
    c.restore();
  }

  Object.assign(root.LastStandRealmArt, { actor, residentBounds, earthSpirit });
})(globalThis);
