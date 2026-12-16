(function (root) {
  'use strict';

  const { rect, icon, sprite } = root.LastStandRealmArt;

  function fire(c, p, clock, level) {
    const pulse = Math.floor(clock * 10) % 5;
    const glow = c.createRadialGradient(p.x, p.y - 16, 3, p.x, p.y - 14, 98 + level * 10);
    glow.addColorStop(0, '#ffc16c4c');
    glow.addColorStop(1, '#ff9b4c00');
    c.fillStyle = glow; c.fillRect(p.x - 135, p.y - 146, 270, 270);
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i / 4;
      const x = p.x + Math.cos(a) * 20, y = p.y + Math.sin(a) * 11;
      rect(c, x - 3, y - 3, 7, 6, '#86786a');
      rect(c, x - 3, y - 3, 6, 2, '#baa17d');
    }
    rect(c, p.x - 13, p.y - 7, 26, 8, '#392626');
    rect(c, p.x - 10, p.y - 23, 20, 17, '#ca563c');
    rect(c, p.x - 7, p.y - 31 + pulse * 2, 14, 23 - pulse * 2, '#f49349');
    rect(c, p.x - 5, p.y - 34 + pulse, 8, 22, '#ffcd73');
    rect(c, p.x - 3, p.y - 18, 8, 11, '#fff0a6');
    for (let j = 0; j < 4; j++) {
      const t = (clock * (10 + j * 3) + j * 9) % 34;
      rect(c, p.x - 10 + j * 5 + Math.sin(t / 5) * 3, p.y - 22 - t, 2, 2, j % 2 ? '#fb9b53' : '#ffe799');
    }
  }

  function hall(c, p, roof, clock) {
    const x = p.x - 33, y = p.y - 35;
    rect(c, x - 2, y + 17, 68, 24, '#252b2a');
    rect(c, x, y + 13, 64, 27, '#83664d');
    rect(c, x + 2, y + 16, 60, 21, '#ab8d62');
    rect(c, x + 1, y + 15, 62, 3, '#655044');
    for (let i = 0; i < 5; i++) {
      rect(c, x + 2, y + 16 + i * 4, 60, 1, '#85704f');
      rect(c, x + i * 14, y + 16, 3, 22, '#594638');
      rect(c, x + 7 + i * 11, y + 18 + i % 3 * 5, 7, 1, '#cfaf7d95');
    }
    for (let i = 0; i < 8; i++) {
      const w = 18 + i * 7;
      rect(c, p.x - w / 2 - 3, y - 20 + i * 4, w + 6, 5, '#353038');
      rect(c, p.x - w / 2, y - 19 + i * 4, w, 3, roof);
      for (let k = 5; k < w; k += 9) rect(c, p.x - w / 2 + k, y - 19 + i * 4, 4, 1, '#efe0ad35');
    }
    rect(c, p.x - 10, y + 16, 17, 24, '#3d2e2e');
    rect(c, p.x - 8, y + 18, 13, 21, '#5c4837');
    rect(c, x + 9, y + 22, 9, 8, '#493b36');
    rect(c, x + 11, y + 23, 5, 4, '#e7ac64');
    rect(c, x + 53, y + 23, 4, 8, '#ffe1a2');
    rect(c, x + 51, y + 30, 8, 2, '#494039');
    rect(c, x + 12, y + 24, 2, 3, Math.floor(clock * 5) % 3 ? '#ffe8a1' : '#e2b168');
    rect(c, x + 52, y + 31, 13, 5, '#735938');
  }

  function archeryRange(c) {
    // The narrow fletching room leaves the right side open for the target.
    rect(c, -33, -3, 66, 7, '#454236');
    rect(c, -28, -35, 33, 36, '#584535');
    rect(c, -24, -33, 24, 30, '#ac8b59');
    for (let x = -22; x <= -4; x += 6) rect(c, x, -29, 1, 24, '#755b3d');
    for (let row = 0; row < 8; row++) {
      const width = 9 + row * 5, y = -54 + row * 3;
      rect(c, -12 - width / 2 - 2, y, width + 4, 4, '#263b36');
      rect(c, -12 - width / 2, y, width, 3, row % 2 ? '#567565' : '#74927a');
    }
    rect(c, -19, -24, 13, 25, '#41372f');
    rect(c, -16, -21, 6, 9, '#f1bd72');
    rect(c, 0, -28, 26, 3, '#ac8c57');
    rect(c, 4, -25, 20, 4, '#416d5a');
    rect(c, 4, -21, 20, 3, '#d0b475');
    rect(c, 4, -18, 20, 3, '#416d5a');
    rect(c, 27, -26, 3, 27, '#5f4c38');
    rect(c, 12, -19, 15, 15, '#594537');
    rect(c, 14, -19, 11, 15, '#bd9660');
    rect(c, 12, -17, 15, 11, '#c7a36b');
    rect(c, 16, -15, 7, 7, '#a25541');
    rect(c, 18, -13, 3, 3, '#f6d18b');
    rect(c, 18, -10, 12, 1, '#d9d4b5');
    rect(c, 28, -11, 3, 2, '#83a88a');
    for (const x of [7, 10]) {
      rect(c, x, -12, 1, 12, '#e0c58b');
      rect(c, x, -13, 2, 3, '#a6c59c');
    }
  }

  function carpenterShed(c) {
    // An open workbench and a low, sloping roof keep this shed horizontal.
    rect(c, -34, -2, 68, 6, '#584735');
    rect(c, -26, -33, 53, 28, '#594139');
    rect(c, -23, -29, 45, 19, '#7c6042');
    rect(c, -20, -27, 20, 12, '#493c31');
    rect(c, -17, -23, 2, 8, '#bd9b65');
    rect(c, -10, -25, 3, 8, '#a7a093');
    rect(c, -12, -25, 7, 2, '#d4c9aa');
    for (let row = 0; row < 7; row++) {
      const left = -21 - 2 * row, right = 12 + 3 * row, y = -48 + row * 3;
      rect(c, left - 2, y, right - left + 4, 4, '#5a3532');
      rect(c, left, y, right - left, 3, row % 2 ? '#a76347' : '#c17a56');
      for (let x = left + 3; x < right - 5; x += 11) rect(c, x, y, 5, 1, '#d69366');
    }
    rect(c, -27, -29, 56, 4, '#c09461');
    rect(c, -24, -25, 4, 26, '#af8153');
    rect(c, 23, -25, 4, 26, '#a77b51');
    rect(c, -14, -12, 35, 4, '#c99d60');
    rect(c, -12, -8, 4, 9, '#80603e');
    rect(c, 15, -8, 4, 9, '#80603e');
    rect(c, -2, -16, 14, 4, '#c5b8a0');
    rect(c, -2, -13, 14, 1, '#6c6f69');
    rect(c, 11, -17, 5, 3, '#5c4136');
    for (const [x, y, width] of [[-34, -5, 17], [-31, -9, 15], [-28, -13, 11]]) {
      rect(c, x, y, width, 4, '#8c693e');
      rect(c, x, y, 4, 4, '#d6a66e');
      rect(c, x + 1, y + 1, 2, 2, '#b4845b');
    }
    rect(c, 5, 0, 16, 2, '#bd9564');
  }

  function farmShed(c) {
    // Raised granary, straw roof, drying bundles and a slatted ramp.
    rect(c, -24, -18, 41, 8, '#63523b');
    rect(c, -20, -31, 34, 17, '#b78c5a');
    rect(c, -9, -27, 12, 13, '#684f37');
    rect(c, -7, -24, 8, 8, '#d1aa71');
    rect(c, -19, -13, 4, 15, '#816347');
    rect(c, 10, -13, 4, 15, '#816347');
    for (let row = 0; row < 8; row++) {
      const left = -10 - 3 * row, y = -54 + row * 3, width = 12 + 6 * row;
      rect(c, left - 2, y, width + 4, 4, '#76623d');
      rect(c, left, y, width, 4, row < 4 ? '#d8b477' : '#bb9558');
      for (let x = left + 2 + row % 2; x < left + width - 1; x += 6) {
        rect(c, x, y + 1, 2, 4, row < 4 ? '#e6c889' : '#cda866');
      }
    }
    for (let step = 0; step < 5; step++) {
      rect(c, -7 + step * 3, -12 + step * 3, 12, 3, '#c89f67');
      rect(c, -7 + step * 3, -9 + step * 3, 12, 1, '#70523d');
    }
    for (const [x, y] of [[-31, -1], [-23, 1], [27, -2]]) {
      rect(c, x, y - 7, 9, 9, '#846945');
      rect(c, x + 1, y - 10, 6, 10, '#b99b65');
      rect(c, x + 2, y - 7, 6, 1, '#e7c682');
    }
    rect(c, 23, -22, 4, 14, '#7f905b');
    rect(c, 25, -23, 8, 5, '#a3a26a');
    rect(c, 27, -19, 5, 5, '#d2b76a');
  }

  function garrison(c, clock) {
    // Canvas pavilion and a shield rack for the rank-and-file soldiers.
    rect(c, -33, -2, 66, 6, '#3c3738');
    rect(c, -1, -58, 2, 23, '#b39c71');
    rect(c, 1, -57, 12 + Math.round(Math.sin(clock * 2) * 2), 6, '#6079a7');
    for (let row = 0; row < 7; row++) {
      const y = -49 + row * 3, width = 8 + row * 8;
      rect(c, -width / 2 - 2, y, width + 4, 4, '#34394f');
      rect(c, -width / 2, y, width, 3, '#697ca6');
      rect(c, -width / 5, y, width * 0.57, 3, '#4c5e87');
      rect(c, -width / 6, y, 4, 3, '#e5c18e');
    }
    rect(c, -27, -28, 54, 4, '#c0b28c');
    rect(c, -24, -24, 48, 25, '#465778');
    rect(c, -22, -23, 10, 21, '#7892b3');
    rect(c, -10, -23, 18, 24, '#292d3e');
    rect(c, 5, -23, 5, 20, '#c2a783');
    rect(c, -29, -25, 3, 25, '#9d8664');
    rect(c, 29, -25, 3, 25, '#9d8664');
    rect(c, 13, -14, 14, 14, '#5b473d');
    rect(c, 13, -18, 14, 5, '#c0ae89');
    rect(c, 15, -16, 10, 8, '#697da2');
    rect(c, 18, -17, 3, 10, '#d7bd92');
    rect(c, 17, -7, 6, 2, '#b19d7d');
  }

  function veteranHall(c, clock) {
    // Stone armory with a red pennant and black iron doors.
    rect(c, -32, -2, 65, 6, '#34343b');
    rect(c, -27, -38, 54, 39, '#585966');
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 6; col++) {
        const x = -25 + col * 8 + (row % 2) * 2, y = -35 + row * 6;
        rect(c, x, y, 7, 5, (row + col) % 3 ? '#93928b' : '#a8a295');
        rect(c, x, y, 7, 1, '#b3ab9b');
      }
    }
    rect(c, -30, -41, 60, 5, '#b3a693');
    for (const x of [-30, -16, 16]) rect(c, x, -48, 14, 10, '#96928b');
    rect(c, -10, -20, 20, 21, '#302f3c');
    rect(c, -7, -24, 14, 4, '#302f3c');
    rect(c, -7, -20, 14, 20, '#514650');
    rect(c, -1, -22, 2, 22, '#292933');
    rect(c, -7, -10, 14, 2, '#ad9670');
    rect(c, -20, -35, 2, 17, '#d0b183');
    rect(c, -26, -33, 15, 11, '#9a484c');
    rect(c, -24, -22, 11, 5, '#9a484c');
    rect(c, -20, -32, 2, 11, '#e4ba76');
    rect(c, -23, -29, 8, 2, '#e4ba76');
    rect(c, 16, -29, 4, 18, '#514652');
    rect(c, 17, -25, 2, 12, '#e1b173');
    rect(c, 5, -60, 2, 19, '#b6ad95');
    rect(c, 7, -60, 14 + Math.round(Math.sin(clock * 2.6) * 2), 8, '#a75351');
    rect(c, 8, -59, 8, 2, '#dc8e6d');
    rect(c, -13, 0, 26, 3, '#9e968a');
  }

  function monastery(c) {
    rect(c, -37, -3, 73, 6, '#505250');
    rect(c, -31, -39, 59, 39, '#686e69');
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 8; col++) {
        const x = -30 + col * 7, y = -37 + row * 5;
        rect(c, x, y, 6, 4, (col + row * 2) % 4 ? '#92978b' : '#afb2a1');
      }
    }
    for (let row = 0; row < 8; row++) {
      const width = 10 + row * 6;
      rect(c, -3 - width / 2, -59 + row * 3, width, 4, row % 2 ? '#435954' : '#68837a');
    }
    for (const x of [-23, -12]) {
      rect(c, x + 1, -28, 4, 3, '#364948');
      rect(c, x, -25, 6, 12, '#364948');
      rect(c, x + 2, -24, 2, 9, '#88cfcd');
    }
    rect(c, 10, -58, 22, 59, '#666c67');
    rect(c, 12, -57, 14, 56, '#b4b6a4');
    rect(c, 14, -52, 11, 13, '#374843');
    rect(c, 16, -48, 7, 6, '#c1a46a');
    rect(c, 18, -42, 3, 2, '#e1c186');
    for (let row = 0; row < 6; row++) {
      const width = 4 + row * 5;
      rect(c, 21 - width / 2, -75 + row * 3, width, 4, row % 2 ? '#435954' : '#68837a');
    }
    rect(c, 20, -79, 2, 7, '#d7b87e');
    rect(c, -6, -21, 14, 22, '#393f3c');
    rect(c, -4, -24, 10, 4, '#393f3c');
    rect(c, -3, -18, 8, 18, '#6b5442');
    rect(c, -8, 0, 18, 3, '#aca18a');
    rect(c, -2, -36, 6, 7, '#4d777b');
    rect(c, 0, -38, 2, 11, '#a6e0d6');
  }

  const workshops = {
    archer: archeryRange, builder: carpenterShed, farmer: farmShed, warrior: garrison, barracks: veteranHall, priest: monastery
  };

  function lodge(c, p, style, clock = 0) {
    const draw = workshops[style];
    if (!draw) return hall(c, p, '#5b6b80', clock);
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y));
    draw(c, clock);
    c.restore();
  }

  function campBody(c, p, clock, level) {
    const x = p.x, y = p.y;
    if (level === 1) {
      rect(c, x - 23, y - 24, 46, 23, '#856845');
      for (let row = 0; row < 10; row++) {
        const width = 12 + row * 5;
        rect(c, x - width / 2 - 2, y - 54 + row * 3, width + 4, 4, '#614737');
        rect(c, x - width / 2, y - 55 + row * 3, width, 3, row % 2 ? '#be9655' : '#d3b46a');
      }
      rect(c, x - 7, y - 20, 14, 20, '#44342d');
      rect(c, x + 12, y - 15, 5, 6, '#ffd989');
    } else if (level === 2) {
      c.save(); c.translate(x, y); c.scale(1.26, 1.16);
      hall(c, { x: 0, y: 1 }, '#8c5145', clock);
      rect(c, -18, -61, 11, 18, '#6f6054');
      rect(c, -20, -63, 15, 4, '#928373');
      rect(c, 24, -37, 13, 23, '#69445a');
      icon(c, 'fire', 25, -33, 1, ['#ffe0a0', '#cb8d55', '#753842']);
      c.restore();
    } else {
      const wall = (left, top, w, h) => {
        rect(c, left - 2, top, w + 4, h, '#3b3b48');
        rect(c, left, top, w, h - 3, '#787a87');
        for (let row = 0; row < Math.floor(h / 7); row++) for (let col = 0; col < Math.floor(w / 10); col++) {
          const stoneX = left + col * 10 + (row % 2) * 2, stoneY = top + row * 7 + 1;
          rect(c, stoneX, stoneY, 8, 5, (col + row) % 3 ? '#969a95' : '#7d8987');
          rect(c, stoneX + 1, stoneY, 6, 1, '#b9b7a67c');
        }
        for (let i = 0; i < w - 5; i += 10) rect(c, left + i, top - 7, 7, 8, '#b2b1af');
      };
      if (level === 4) {
        wall(x - 14, y - 98, 30, 50);
        rect(c, x - 4, y - 100, 9, 24, '#715b86');
        rect(c, x - 2, y - 97, 5, 13, '#f5ce82');
      }
      wall(x - 27, y - 73, 54, 60);
      wall(x - 48, y - 51, 27, 49);
      wall(x + 22, y - 51, 27, 49);
      wall(x - 25, y - 29, 51, 29);
      rect(c, x - 10, y - 20, 21, 21, '#36353c');
      rect(c, x - 7, y - 24, 15, 6, '#444454');
      rect(c, x - 24, y - 80, 2, 16, '#c6b191');
      rect(c, x - 22, y - 79, 13, 10, '#894966');
      rect(c, x - 17, y - 77, 4, 5, '#e8be77');
      rect(c, x - 12, y - 78, 5 + Math.round(Math.sin(clock * 4) * 2), 8, '#774460');
      rect(c, x - 36, y - 36, 5, 8, '#eacd87');
      rect(c, x + 33, y - 36, 5, 8, '#eacd87');
    }
  }

  function tent(c, p, merchant = false) {
    // A-frame canvas tent: crossed ridge poles, an open flap, guy ropes and pegs.
    const x = Math.round(p.x), y = Math.round(p.y);
    const light = merchant ? '#e9d8b4' : '#cdb68a', mid = merchant ? '#c9b58f' : '#a8916a', dark = merchant ? '#8e7a5c' : '#76654c';
    const stripe = merchant ? ['#b6503f', '#8c3a33'] : null;
    rect(c, x - 26, y - 1, 52, 4, '#17202063');
    for (const side of [-1, 1]) { // guy ropes and pegs
      for (let i = 0; i < 9; i++) rect(c, x + side * (14 + i * 1.4), y - 17 + i * 2, 1, 1, '#5e5040');
      rect(c, x + side * 27 - 1, y - 2, 2, 3, '#6f5438');
    }
    for (let r = 0; r < 28; r++) {
      const half = Math.round(r * 0.78) + 1, yy = y - 28 + r;
      rect(c, x - half, yy, half, 1, light);
      rect(c, x, yy, half, 1, mid);
      if (stripe) for (let k = -half; k < half; k++) if (Math.floor((k + 40) / 5) % 2 === 0) rect(c, x + k, yy, 1, 1, stripe[k < 0 ? 0 : 1]);
      rect(c, x + half - 1, yy, 1, 1, dark);
      if (r % 7 === 6) rect(c, x - half + 2, yy, half * 2 - 4, 1, stripe ? '#00000018' : '#00000014');
    }
    rect(c, x - 1, y - 28, 2, 28, dark); // ridge seam
    // open flap with a dark interior and a folded panel
    for (let r = 0; r < 15; r++) {
      const half = Math.round(r * 0.42) + 1, yy = y - 15 + r;
      rect(c, x - half, yy, half * 2, 1, '#2a2125');
      rect(c, x - half - 2, yy, 2, 1, stripe ? '#f4e7c9' : '#e2cfa4');
    }
    rect(c, x - 3, y - 4, 6, 4, '#3a2e2b');
    rect(c, x - 1, y - 6, 2, 2, merchant ? '#f0c56a' : '#d08a4a'); // a lantern / ember inside
    if (!merchant) { rect(c, x - 13, y - 13, 5, 4, '#8d6e4f'); rect(c, x - 13, y - 13, 5, 1, '#a88560'); rect(c, x + 8, y - 8, 4, 3, '#6a5a44'); }
    // crossed poles at the apex
    rect(c, x - 4, y - 34, 2, 2, '#6f5438'); rect(c, x - 3, y - 32, 2, 3, '#6f5438');
    rect(c, x + 2, y - 34, 2, 2, '#8a6a46'); rect(c, x + 1, y - 32, 2, 3, '#8a6a46');
    if (merchant) { rect(c, x - 1, y - 42, 2, 10, '#8a6a46'); rect(c, x + 1, y - 42, 8, 4, '#c0473f'); rect(c, x + 1, y - 42, 8, 1, '#e07a5f'); }
  }

  function wall(c, p, object) {
    const rank = object.rank || 1, w = 37, h = rank >= 3 ? 42 : rank === 2 ? 22 : 27;
    const x = p.x - 18, y = p.y - h + 3;
    if (object.gatePost) {
      const cap = p.y - (rank === 3 ? 39 : 31);
      rect(c, p.x - 14, cap, 28, p.y - cap + 3, rank === 1 ? '#5e4738' : '#514f59');
      rect(c, p.x - 10, cap + 4, 20, p.y - cap - 2, rank === 1 ? '#a47d50' : '#95938c');
      for (let top = cap + 9; top < p.y; top += 6) rect(c, p.x - 10, top, 20, 2, rank === 1 ? '#75583e' : '#706f76');
      rect(c, p.x - 17, cap, 34, 5, rank === 1 ? '#ccb080' : '#b7b0a0');
      if (rank === 3) for (const dx of [-14, 7]) rect(c, p.x + dx, cap - 5, 7, 6, '#b7b0a0');
      rect(c, p.x - 2, cap + 10, 4, 6, '#f7ce83');
      return;
    }
    if (object.gate) {
      const frame = rank === 1 ? '#775638' : '#77757d';
      const trim = rank === 1 ? '#c3a270' : '#b4a99c';
      rect(c, x, y, 7, h, frame);
      rect(c, x + 30, y, 7, h, frame);
      rect(c, x, y, 37, 7, trim);
      if (object.closed) {
        rect(c, x + 7, y + 7, 23, h - 7, rank === 1 ? '#a17c4d' : '#655a55');
        for (let dx = 9; dx < 29; dx += 5) rect(c, x + dx, y + 8, 2, h - 8, '#4e423a');
        rect(c, x + 6, y + Math.floor(h * 0.65), 25, 4, '#453a37');
        rect(c, x + 16, y + Math.floor(h * 0.65) + 1, 5, 2, '#e8bd77');
      } else {
        rect(c, x + 9, y + h - 4, 19, 3, '#c2a67a7a');
        rect(c, x + 7, y + 7, 4, 12, '#947147');
        rect(c, x + 26, y + 7, 4, 12, '#947147');
      }
      return;
    }
    if (rank === 1) {
      rect(c, x, y + 7, w, h - 6, '#64503a');
      for (let i = 0; i < 7; i++) {
        rect(c, x + i * 5, y + i % 2 * 3, 5, h - i % 2 * 3, '#967447');
        rect(c, x + i * 5, y + 5, 2, h - 8, '#b9955e');
        rect(c, x + i * 5 + 4, y + 5, 1, h - 5, '#584132');
      }
      rect(c, x, y + h - 8, w, 4, '#746041');
    } else {
      rect(c, x, y, w, h, '#504e53');
      for (let r = 0; r < Math.floor(h / 7); r++) {
        for (let j = 0; j < 4; j++) rect(c, x + 1 + j * 9, y + 1 + r * 7, 8, 5, (r + j) % 2 ? '#8b8580' : '#a49a8a');
      }
      if (rank === 3) for (let k = 0; k < 4; k++) rect(c, x + k * 10, y - 5, 7, 6, '#aea497');
      rect(c, x, y + h - 4, w, 3, '#494649');
    }
  }

  // The back-left bed is the farmer's work tile. Keep soil and crops below moving actors.
  function farmGarden(c) {
    const block = (x, y, w, h, color) => rect(c, x, y, w, h, color);
    const timber = '#95613e', sun = '#dbad70', dark = '#593e32';
    function post(x, y) {
      block(x - 1, y - 7, 3, 8, dark);
      block(x - 1, y - 6, 2, 6, timber);
      block(x - 1, y - 7, 3, 2, sun);
    }
    function fence(x, y, length) {
      block(x, y - 5, length, 3, dark);
      block(x, y - 5, length, 1, '#d9a76a');
      block(x, y - 4, length, 1, timber);
      for (const dx of [0, Math.floor(length / 2), length]) post(x + dx, y);
    }
    // Two short rails leave a gap at the end of the path from the door.
    fence(-32, -21, 29);
    for (const x of [-32, 32]) {
      block(x - 1, x < 0 ? -21 : 3, 2, x < 0 ? 44 : 20, dark);
      block(x - 1, x < 0 ? -21 : 3, 1, x < 0 ? 44 : 20, '#b38352');
      if (x < 0) post(x, -9);
      post(x, 3);
      post(x, 15);
    }
    block(5, -6, 10, 7, '#9b764969');
    block(0, -3, 9, 8, '#9b764969');
    block(-4, 1, 9, 26, '#936d4166');
    for (const [x, y] of [[11, -3], [6, 0], [1, 4], [-1, 11], [0, 19], [1, 24]]) {
      block(x - 2, y, 5, 2, '#ac8953');
      block(x - 2, y, 4, 1, '#d5b97d');
    }
    // Each plot has a raised rim, shaded furrows and two staggered crop rows.
    function bed(x, y, crop) {
      block(x - 1, y, 25, 18, '#4b352a');
      block(x, y - 1, 23, 17, '#96613c');
      for (let row = 0; row < 2; row++) {
        const base = y + 6 + row * 8;
        block(x, base - 3, 23, 4, '#67402d');
        block(x, base + 1, 23, 1, '#b77d49');
        for (let i = 0; i < 4; i++) {
          const u = x + 2 + i * 6 + row, v = base - ((i + row) % 2);
          if (crop === 'wheat') {
            block(u - 1, v - 5, 3, 6, '#ae732b');
            block(u, v - 9, 2, 8, '#e3a83a');
            block(u - 1, v - 8, 2, 3, '#ffe298');
            block(u - 2, v - 4, 2, 2, '#ecd061');
            block(u + 2, v - 6, 1, 4, '#c49532');
          } else {
            const root = crop === 'carrot';
            block(u - 2, v - 3, 5, 4, '#354728');
            block(u - 2, v - 5, 2, 4, '#7eab4c');
            block(u + 1, v - 4, 2, 3, '#669343');
            block(u - 1, v - 6, 2, 3, '#b5cc60');
            block(u - 1, v - 2, 3, 2, root ? '#e78739' : '#9cbe58');
            if (!root) block(u - 1, v - 4, 2, 2, '#d1df81');
          }
        }
      }
    }
    bed(-28, -20, 'carrot');
    bed(-28, 6, 'wheat');
    bed(6, 6, 'cabbage');
    fence(-32, 27, 27);
    fence(5, 27, 27);
  }

  function farmhouse(c, rank) {
    const block = (x, y, w, h, color) => rect(c, x, y, w, h, color);
    const stone = rank >= 2, manor = rank === 3;
    const [light, tile, shade] = manor ? ['#99b7a1', '#547c75', '#345257']
      : stone ? ['#e08f59', '#b35e40', '#753d34'] : ['#f5cf7e', '#cc9149', '#976133'];
    const beam = '#62402e', ink = '#392a28';
    // Narrow timber frame, a recessed door and a warm divided window.
    block(-13, -23, 26, 24, ink);
    block(-12, -21, 24, 19, stone ? '#c6b69a' : '#d3a369');
    for (let y = -18; y < -2; y += 5) {
      block(-12, y, 24, 1, stone ? '#a3937f' : '#b78452');
      if (stone) block(y % 2 ? 0 : 3, y - 4, 1, 4, '#a99982');
    }
    for (const x of [-13, 10]) block(x, -22, 3, 22, beam);
    block(-14, -3, 28, 4, stone ? '#77716a' : beam);
    block(-10, -15, 10, 16, ink);
    block(-8, -13, 6, 13, '#8e5836');
    block(-8, -13, 2, 13, '#b87945');
    block(-4, -7, 2, 2, '#ffd478');
    block(-11, 0, 12, 2, '#b19976');
    block(2, -16, 8, 10, beam);
    block(3, -15, 6, 7, '#ffce70');
    block(3, -15, 6, 3, '#fff1ad');
    block(5, -15, 1, 7, '#a66234');
    block(1, -7, 10, 2, '#75432d');
    if (manor) {
      block(2, -9, 8, 3, '#547338');
      for (const x of [2, 5, 8]) block(x, -10 + x % 2, 2, 2, '#ec8c77');
    }
    // The steep roof grows upwards at each tier, keeping the same foundation.
    const top = -40 - (rank - 1) * 3;
    block(7, top + 1, 5, 16, stone ? '#91857c' : '#885c44');
    block(6, top, 7, 3, stone ? '#c0b29c' : '#b78457');
    block(-15, -23, 30, 4, ink);
    for (let row = 0; row < 7; row++) {
      const w = 5 + 2 * row;
      const y0 = Math.round(top + row * (-21 - top) / 7);
      const y1 = Math.round(top + (row + 1) * (-21 - top) / 7);
      block(-w, y0, 2 * w, y1 - y0, tile);
      block(-w, y0, 3, y1 - y0, light);
      block(w - 5, y0, 5, y1 - y0, shade);
      block(-w, y1 - 1, 2 * w, 1, shade);
      for (let i = -w + 4 + row % 2 * 3; i < w - 4; i += 7) block(i, y0, 2, 1, light);
    }
    block(-5, top - 1, 10, 2, light);
    if (stone) {
      block(-6, -26, 12, 7, beam);
      block(-3, -28, 6, 8, '#deb47a');
      block(-2, -26, 4, 5, ink);
      block(-1, -25, 2, 3, '#ffd780');
      for (let i = 0; i < 3; i++) block(-2 - i * 2, -31 + i * 2, 4 + i * 4, 2, shade);
    }
  }

  function nest(c, p, main, destroyed, alarm) {
    const y = p.y - (main ? 38 : 23);
    const shade = destroyed ? '#62545a' : alarm ? '#754251' : '#59424f';
    rect(c, p.x - 20, p.y - 8, 40, 10, '#322c36');
    rect(c, p.x - 17, y + 10, 34, p.y - y - 10, shade);
    rect(c, p.x - 12, y + 5, 25, 17, '#876171');
    rect(c, p.x - 8, y, 15, 8, '#9e6b77');
    rect(c, p.x - 10, y + 13, 20, 10, destroyed ? '#3a2d33' : '#392239');
    if (!destroyed) {
      rect(c, p.x - 7, y + 16, 4, 3, '#ef9871');
      rect(c, p.x + 4, y + 16, 4, 3, '#ef9871');
    }
  }

  function tower(c, p, rank = 1) {
    wall(c, p, { rank: 3 });
    const top = p.y - (rank === 1 ? 52 : 61);
    const stone = rank === 3 ? '#bab6a1' : '#b7a18c';
    if (rank >= 2) {
      rect(c, p.x - 17, top + 4, 34, 15, '#656b61');
      for (const x of [-10, 6]) rect(c, p.x + x, top + 7, 4, 9, '#242d2a');
    }
    rect(c, p.x - 20, top, 40, 8, stone);
    for (let i = 0; i < 4; i++) rect(c, p.x - 19 + i * 10, top - 6, 7, 7, stone);
    if (rank === 3) {
      rect(c, p.x - 2, top - 17, 2, 17, '#c5aa78');
      rect(c, p.x, top - 17, 13, 7, '#a65d4e');
      rect(c, p.x + 2, top - 16, 8, 2, '#d88c65');
    }
  }

  function timber(c, x, y, endX, endY, width, color, light) {
    const dx = endX - x, dy = endY - y;
    const count = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 2);
    for (let step = 0; step <= count; step++) {
      const px = Math.round((x + dx * step / count) / 2) * 2;
      const py = Math.round((y + dy * step / count) / 2) * 2;
      rect(c, px - width / 2, py - width / 2, width, width, color);
    }
    if (light) timber(c, x - 1, y - 2, endX - 1, endY - 2, 2, light);
  }

  function cartWheel(c, x, y, angle, rear = false) {
    const rim = rear ? '#433736' : '#373038';
    rect(c, x - 8, y - 10, 16, 20, rim);
    rect(c, x - 11, y - 7, 22, 14, rim);
    rect(c, x - 8, y - 7, 16, 14, rear ? '#584439' : '#70533c');
    rect(c, x - 5, y - 8, 10, 2, rear ? '#705640' : '#b48a59');
    for (let i = 0; i < 4; i++) {
      const turn = angle + i * Math.PI / 2;
      timber(c, x, y, x + Math.cos(turn) * 8, y + Math.sin(turn) * 7, 2, rear ? '#765940' : '#c89963');
    }
    rect(c, x - 3, y - 3, 6, 6, '#4c4c4a');
    rect(c, x - 1, y - 2, 3, 3, '#c7b18c');
  }

  function siegeCart(c, p, cart = {}, clock = 0) {
    const firing = cart.motion?.kind === 'throw' && clock < cart.motion.until;
    const progress = firing ? Math.min(1, Math.max(0, (clock - cart.motion.starts) / 0.6)) : 0;
    const swing = progress < 0.24 ? progress / 0.24 : (1 - progress) / 0.76;
    const throwingAngle = Math.PI - 0.3 + 1.76 * swing;
    const wheelAngle = Math.floor((cart.stride || 0) / 3) * Math.PI / 8;
    c.save();
    c.translate(Math.round(p.x), Math.round(p.y));
    if (Math.cos((firing ? cart.motion.angle : cart.angle) || 0) < 0) c.scale(-1, 1);
    cartWheel(c, -15, -12, wheelAngle, true);
    cartWheel(c, 25, -12, wheelAngle, true);
    rect(c, -34, -16, 68, 8, '#553b32');
    rect(c, -32, -18, 64, 4, '#d0a36b');
    rect(c, -35, -12, 71, 4, '#9b6b48');
    timber(c, -20, -18, 1, -50, 6, '#5c4538', '#9c7856');
    timber(c, 24, -18, 1, -50, 6, '#5c4538');
    timber(c, -24, -14, -5, -45, 8, '#906044', '#d6a470');
    timber(c, 19, -14, -5, -45, 8, '#73513c', '#b6865a');
    rect(c, -19, -29, 29, 4, '#ab7b54');
    rect(c, -13, -31, 5, 8, '#514b48');
    rect(c, 7, -31, 5, 8, '#514b48');
    const pivotX = -4, pivotY = -43;
    const tipX = pivotX + Math.cos(throwingAngle) * 32, tipY = pivotY + Math.sin(throwingAngle) * 32;
    const tailX = pivotX - Math.cos(throwingAngle) * 15, tailY = pivotY - Math.sin(throwingAngle) * 15;
    timber(c, tipX, tipY, tailX, tailY, 6, '#66412f', '#d6aa73');
    rect(c, pivotX - 4, pivotY - 4, 8, 8, '#504b46');
    rect(c, pivotX - 2, pivotY - 2, 4, 4, '#f0c98f');
    rect(c, tailX - 2, tailY, 4, 8, '#af926e');
    rect(c, tailX - 8, tailY + 6, 16, 13, '#41414a');
    rect(c, tailX - 6, tailY + 7, 12, 4, '#93928b');
    rect(c, tailX - 6, tailY + 15, 12, 3, '#626267');
    if (!firing || progress > 0.8) {
      timber(c, tipX, tipY, tipX - 5, tipY + 8, 2, '#ddc193');
      rect(c, tipX - 10, tipY + 6, 11, 5, '#493938');
      rect(c, tipX - 9, tipY + 3, 7, 5, '#85898d');
      rect(c, tipX - 7, tipY + 2, 4, 2, '#c7bfae');
    }
    cartWheel(c, -23, -4, wheelAngle);
    cartWheel(c, 18, -4, wheelAngle);
    c.restore();
  }

  const SATELLITE = [
    '.......DD',
    '......DGGD',
    '...D..DLGD.D',
    '..DGD.DLLDDGD',
    '..DGGGLLLGGGDD',
    '.DGGGDGGGDLGGD',
    '.DGDDDKKKDDDGGD',
    'DDGDKKKKKKKDGGDD',
    'DGDDKKLSLKKDDGDDD',
    'DDDDKKSSSKKDDDDDD',
    '.DDDDDKKKDDDDDDD',
    '...DDD...DD.DD'
  ].map(row => row.padEnd(17, '.'));

  function sporeRoots(c, p, progress) {
    const roots = [[-5, 0, 0], [4, 2, 0.12], [-10, 3, 0.25], [10, -1, 0.32], [-16, 4, 0.45],
      [16, 0, 0.58], [-21, 2, 0.7], [21, 3, 0.78], [-15, -5, 0.86], [13, -6, 0.93]];
    for (const [x, y, starts] of roots) {
      if (progress < starts) continue;
      rect(c, p.x + x - 4, p.y + y - 2, 9, 5, '#3f343e');
      rect(c, p.x + x - 2, p.y + y - 2, 4, 3, '#9ba65f');
    }
  }

  function satellite(c, p, stage = 1) {
    sporeRoots(c, p, 1);
    if (stage >= 2) {
      sporeRoots(c, { x: p.x - 16, y: p.y + 3 }, 0.6);
      sporeRoots(c, { x: p.x + 17, y: p.y + 3 }, 0.7);
      rect(c, p.x - 15, p.y - 39, 6, 23, '#656751');
      rect(c, p.x + 12, p.y - 38, 7, 24, '#655268');
    }
    if (stage >= 3) {
      rect(c, p.x - 6, p.y - 51, 12, 22, '#403445');
      rect(c, p.x - 3, p.y - 49, 6, 9, '#d5a483');
    }
    sprite(c, SATELLITE, p.x - 25.5, p.y - 33, 3, {
      D: '#3a303e', G: stage >= 3 ? '#765368' : '#66744f', L: stage >= 2 ? '#b0aa67' : '#9ba65f', K: '#242732', S: stage >= 3 ? '#e2a785' : '#c1bc71'
    });
  }

  function coffin(c, p, planted = false, angle = 0) {
    const x = p.x, y = p.y - (planted ? 1 : 10), w = planted ? 24 : 15;
    rect(c, x - w / 2 + 4, y - 34, w - 8, 4, '#2e232b');
    rect(c, x - w / 2, y - 30, w, 23, '#30262d');
    rect(c, x - w / 2 + 2, y - 29, w - 4, 20, '#715346');
    rect(c, x - w / 2 + 2, y - 29, w - 4, 3, '#af8560');
    rect(c, x - w / 2 + 2, y - 19, w - 4, 3, '#44434b');
    rect(c, x - 2, y - 24, 3, 14, '#c6ac86');
    rect(c, x - 4, y - 21, 7, 3, '#c6ac86');
    if (planted) rect(c, x + Math.sign(Math.cos(angle)) * 10 - 2, y - 7, 4, 3, '#e0b877');
  }


  // Static buildings are painted once into polished, outlined bitmaps. Pieces
  // that animate slowly (pennants, flickering windows) get a handful of frames.
  const { polished } = root.LastStandRealmArt;
  const ORIGIN = { x: 0, y: 0 };
  const beat = clock => Math.floor(clock * 4) % 8;
  const FINISH = { outline: '#16141b', light: 0.12, shade: 0.15, grain: 0.05 };

  function camp(c, p, clock, level) {
    if (!level) return fire(c, p, clock, level);
    polished(c, 'camp|' + level + '|' + beat(clock), 140, 132, 70, 122, p.x, p.y, ctx => campBody(ctx, ORIGIN, clock, level), FINISH);
    fire(c, { x: p.x + (level >= 3 ? 47 : 32), y: p.y + 9 }, clock, level);
  }
  function lodgeCached(c, p, style, clock = 0) {
    const animated = !workshops[style] || style === 'warrior' || style === 'barracks';
    polished(c, 'lodge|' + style + '|' + (animated ? beat(clock) : 0), 116, 100, 58, 90, p.x, p.y,
      ctx => lodge(ctx, ORIGIN, style, clock), FINISH);
  }
  function tentCached(c, p, merchant = false) {
    polished(c, 'tent|' + merchant, 64, 50, 32, 44, p.x, p.y, ctx => tent(ctx, ORIGIN, merchant), FINISH);
  }
  function wallCached(c, p, object) {
    const key = 'wall|' + (object.rank || 1) + '|' + !!object.gate + '|' + !!object.closed + '|' + !!object.gatePost;
    polished(c, key, 48, 56, 24, 50, p.x, p.y, ctx => wall(ctx, ORIGIN, object), { ...FINISH, grain: 0.06 });
  }
  function farmGardenCached(c, p) {
    polished(c, 'farmGarden', 72, 60, 36, 30, p.x, p.y, farmGarden,
      { ...FINISH, outline: '#36291f', light: 0.06, shade: 0.08 });
  }
  function farmhouseCached(c, p, rank = 1) {
    polished(c, 'farmhouse|' + rank, 38, 54, 19, 50, p.x, p.y, ctx => farmhouse(ctx, rank), FINISH);
  }
  function nestCached(c, p, main, destroyed, alarm) {
    polished(c, 'nest|' + !!main + '|' + !!destroyed + '|' + !!alarm, 50, 50, 25, 44, p.x, p.y,
      ctx => nest(ctx, ORIGIN, main, destroyed, alarm), FINISH);
  }
  function towerCached(c, p, rank = 1) {
    polished(c, 'tower|' + rank, 50, 84, 25, 78, p.x, p.y, ctx => tower(ctx, ORIGIN, rank), FINISH);
  }
  function satelliteCached(c, p, stage = 1) {
    polished(c, 'satellite|' + stage, 64, 66, 32, 58, p.x, p.y, ctx => satellite(ctx, ORIGIN, stage), FINISH);
  }
  function coffinCached(c, p, planted = false, angle = 0) {
    const side = planted ? Math.sign(Math.cos(angle)) || 1 : 0;
    polished(c, 'coffin|' + planted + '|' + side, 32, 44, 16, 38, p.x, p.y, ctx => coffin(ctx, ORIGIN, planted, angle), FINISH);
  }

  Object.assign(root.LastStandRealmArt, { fire, lodge: lodgeCached, camp, tent: tentCached, wall: wallCached,
    farmGarden: farmGardenCached, farmhouse: farmhouseCached,
    nest: nestCached, tower: towerCached, siegeCart, satellite: satelliteCached, sporeRoots, coffin: coffinCached });
})(globalThis);
