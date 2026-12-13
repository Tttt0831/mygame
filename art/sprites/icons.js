(function (root) {
  'use strict';

  const { rect, sprite } = root.LastStandRealmArt;

  const ICONS = {
    wall: ['.GG.GG.GG.', '.GG.GG.GG.', '.HGHGGHGG.', '.HGHGGHGG.', '.HGHGGHGG.', '.GGGGGGGG.', '.HHHHHHHH.', '.GGGGGGGG.', '.HGHGGHGG.', '.HH.HH.HH.'],
    stone: ['.LLL.LLL..', '.HHH.HHH..', 'LL.LLL.LLL', 'HH.HHH.HHH', '.LLL.LLL..', '.HHH.HHH..', 'LL.LLL.LLL', 'HH.HHH.HHH', 'LLLLLLLLLL', '.HHHHHHHH.'],
    gate: ['.GGGGGGGG.', 'GGGGGGGGGG', 'HHHHHHHHHH', 'GG......GG', 'HG..LL..GH', 'HG..LL..GH', 'HG......GH', 'HG......GH', 'HG......GH', 'GG......GG'],
    clear: ['..LLL.....', '.LLLLG....', '.LLLLG....', '..LLGG....', '....GG....', '.....GG...', '......GG..', '.......GG.', '........GG', '.........G'],
    farm: ['..L.....L.', '.LLL...LLL', '..G.....G.', '..G..L..G.', 'G.G.LLL.G.', 'H...G...H.', 'G.G.G.G.G.', 'H.H.G.H.H.', 'G.G.G.G.G.', 'HHHHHHHHHH'],
    tower: ['L.L.L.L.L.', 'LLLLLLLLLL', '.HHLLLLHH.', '..LLGGLL..', '..LG..GL..', '..LG..GL..', '..LLGGLL..', '..LLLLLL..', '.HHHHHHHH.', 'HHHHHHHHHH'],
    siege: ['......L...', '.....LL...', '....L.G...', '...L..G...', '..G...G...', '.GGGGGGGG.', '.HGGGGGGH.', '..L....L..', '.LGL..LGL.', '..L....L..'],
    altar: ['.LLL..LLL.', '.LHGLLGHL.', '.LHLLLLHL.', '.LHLGGLHL.', '.LHLGLLHL.', '.LHLLLLHL.', '.LH.LL.HL.', '.LLGHHGLL.', '..HHHHHH..', '..........'],
    workshop: ['....LL....', '...LLLL...', '..LLLLLL..', '.LLLGLLLL.', 'LLLLGGLLLL', '.HHGGGGHH.', '.HGHHHHGH.', '.HG.GG.GH.', '.HG.GG.GH.', '.HHHHHHHH.'],
    bow: ['...G.GL...', '....G.L...', '.....GL...', '......L...', 'GGGGGGGGL.', '......L...', '.....GL...', '....G.L...', '...G.GL...', '..G.......'],
    sword: ['.......LL.', '......LLL.', '.....LLL..', '....LLL...', '...LLL....', '.GLLL.....', '..GL......', '.G.GG.....', 'GG........', 'H.........'],
    shield: ['..LLLLLL..', '.LLGGGGLL.', '.LGGLGGL.', '.LGLLLGL.', '.LGGLGGL.', '..LGLGL...', '..LGGGL...', '...LGL....', '....L.....', '..........'],
    build: ['.LLLLL....', 'LLLLLLL...', '.LHHLGG...', '.....GG...', '.....GG...', '.....GG...', '.....GG...', '.....GG...', '.....GG...', '.....HH...'],
    rank: ['....LL....', '...LLLL...', '..LLGLLL..', '.LLGGGGLL.', 'LLGGGGGGLL', '...GGGG...', '...GGGG...', '...GGGG...', '...HHHH...', '..........'],
    map: ['.LL...LL..', 'LLLL.LLLL.', 'LGGLLGGGL.', 'LGGLGGGGL.', 'LGGG.GGGL.', 'LGGLGGGGL.', 'LLGLLLGGL.', '.LLL.LLLL.', '..LL...L..', '..........'],
    fire: ['....L.....', '....LL....', '...LLLG...', '..GLLLG...', '.GLLLLGG..', '.GLGLLGG..', '.GLLLLGG..', '..GLLGG...', '.HHHHHHHH.', 'HHHHHHHHHH'],
    staff: ['....L.....', '...LLL....', '....LG....', '.....GG...', '.....GG...', '....GG....', '....GG....', '...GG.....', '...GG.....', '..HH......'],
    gem: ['....LL....', '...LLLL...', '..LGGLLL..', '.LGGGGLLL.', '.LGLGGGGH.', '..LGGGGH..', '...LGGH...', '....LH....', '..........', '..........'],
    seal: ['...LLLL...', '..LGGGGL..', '.LGGLLGGL.', '.LGLGGLGL.', '.LGLGGLGL.', '..LGLLGL..', '...LLLL...', '..GGHHGG..', '..G.H..G..', '..H....H..'],
    rune: ['...LLLL...', '..LLGGL...', '..LGHGL...', '.LGHLGGL..', '.LGLLLGL..', '.LGHLHGL..', '.LGGLGGL..', '..LGGGL...', '..HHHHH...', '..........'],
    signal: ['...L......', '...LLLLLL.', '...LGGGGL.', '...LLLLL..', '...LGG....', '...L......', '...L......', '...L......', '..HHH.....', '..........'],
    hand: ['....LL....', '...LGGL...', '..LGGLGLL.', 'LGGGLGGLG.', 'LGGGGGGGG.', '.LGGGGGGL.', '.LGGGGGGL.', '..LGGGGL..', '...HHHH...', '..........'],
    // spell icons for the king's skill bar (2026-12-13)
    bolt: ['......LL..', '.....LL...', '....LLG...', '...LLLLL..', '....GLL...', '....LL....', '...LG.....', '..LG......', '.LG.......', 'H.........'],
    whirl: ['LLLLLLLLL.', '.GGGGGGG..', '..LLLLLL..', '...GGGG...', '...LLLL...', '....GGG...', '....LL....', '...GG.....', '...L......', '..H.......'],
    flame: ['....L.....', '...LL.....', '...LLL.L..', '..LLGLLL..', '..LGGGLL..', '.LLGHGGL..', '.LGGHHGL..', '.LGHHHGL..', '..LGGGL...', '...LLL....'],
    bounty: ['...LLLL...', '..LGGGGL..', '.LGLLLLGL.', '.LGLGGLGL.', '.LGLLLLGL.', '..LGGGGL..', '...LLLL...', '.LLLLLLLL.', '.GGGGGGGG.', '.HHHHHHHH.'],
    halo: ['..LLLLLL..', '.L......L.', '..LLLLLL..', '....GG....', '...GGGG...', '..GGGGGG..', '.G.GGGG.G.', '...GGGG...', '...G..G...', '..HH..HH..'],
    sprout: ['....LL....', '..LLGL....', '.LGGL..LL.', '..L..LLGL.', '....LGGL..', '....GL....', '....G.....', '....G.....', '..HHHHH...', '.HHHHHHH..'],
    star: ['....L.....', '....L.....', '...LGL....', 'LLLGGGLLL.', '.LGGGGGL..', '..LGGGL...', '..LGLGL...', '.LGH.HGL..', '.LH...HL..', '..........']
  };

  function icon(c, name, x, y, scale, colors = ['#f3dba2', '#b98b56', '#654a38']) {
    sprite(c, ICONS[name] || ICONS.workshop, x, y, scale, { L: colors[0], G: colors[1], H: colors[2] }, false, false);
  }

  function coinPouch(c, x, y, coins) {
    rect(c, x + 7, y + 4, 31, 8, '#5b392c');
    rect(c, x + 11, y + 2, 24, 8, '#a47548');
    rect(c, x + 4, y + 14, 38, 31, '#4e3429');
    rect(c, x + 2, y + 19, 42, 20, '#805037');
    rect(c, x + 9, y + 15, 27, 27, '#a77449');
    rect(c, x + 10, y + 10, 27, 4, '#e7bf76');
    rect(c, x + 25, y + 8, 4, 11, '#cea471');
    for (let i = 0; i < Math.min(6, Math.ceil(coins / 5)); i++) {
      const dx = i % 3 * 8, dy = Math.floor(i / 3) * 6;
      rect(c, x + 12 + dx, y + 23 + dy, 7, 5, '#d69249');
      rect(c, x + 13 + dx, y + 23 + dy, 5, 2, '#f9d987');
    }
  }

  Object.assign(root.LastStandRealmArt, { icon, coinPouch });
})(globalThis);
