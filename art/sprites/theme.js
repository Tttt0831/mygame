(function (root) {
  'use strict';

  const INK = '#18241f', PANEL = '#202c26', BORDER = '#725f46', GOLD = '#eac38a', TEXT = '#f3e5cb', MUTE = '#b4bea3';
  const PERIOD = { day: '#efc886', night: '#a3b8da', blood: '#ff9584' };
  const CAMP_NAMES = ['篝火', '茅屋', '大木屋', '石头城堡', '王家要塞'];
  const MAP_FRAME = { x: 166, y: 154, w: 630, h: 332 };
  const ROLE_ICONS = { archer: 'bow', builder: 'build', warrior: 'shield', farmer: 'farm', barracks: 'shield', priest: 'gem' };
  const PART_ICONS = { craft: 'stone', battle: 'gem', patron: 'seal', explore: 'rune' };

  root.LongNightTheme = { INK, PANEL, BORDER, GOLD, TEXT, MUTE, PERIOD, CAMP_NAMES, MAP_FRAME, ROLE_ICONS, PART_ICONS };
})(globalThis);
