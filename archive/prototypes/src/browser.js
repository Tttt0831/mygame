(function () {
  'use strict';
  const canvas = document.getElementById('game');
  const flags = new URLSearchParams(window.location.search);
  let storage = null;
  try { storage = window.localStorage; } catch (_) { /* Private contexts can deny storage. */ }
  const Game = flags.has('mvp') ? globalThis.LastStand.Game
    : globalThis.LastStandCampaign.Campaign;
  const game = new Game(canvas, storage);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    game.resize(rect.width * dpr, rect.height * dpr);
  }
  function pos(event) {
    const rect = canvas.getBoundingClientRect();
    return game.point(
      (event.clientX - rect.left) * canvas.width / rect.width,
      (event.clientY - rect.top) * canvas.height / rect.height
    );
  }
  canvas.addEventListener('pointerdown', event => {
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    const p = pos(event);
    game.pointerDown(p.x, p.y, event.pointerId, event.pointerType === 'touch', event.button);
  });
  canvas.addEventListener('pointermove', event => {
    const p = pos(event);
    game.pointerMove(p.x, p.y, event.pointerId, event.pointerType === 'touch');
  });
  canvas.addEventListener('pointerup', event => game.pointerUp(event.pointerId, event.pointerType === 'touch'));
  canvas.addEventListener('pointercancel', event => game.pointerUp(event.pointerId, event.pointerType === 'touch'));
  canvas.addEventListener('pointerleave', () => { game.pointer.hover = false; });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  window.addEventListener('keydown', event => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    if (!event.repeat) game.keyDown(event.code);
  });
  window.addEventListener('keyup', event => game.keyUp(event.code));
  window.addEventListener('blur', () => {
    if (game.clearInput) game.clearInput();
    else { game.keys.clear(); game.pointer.down = false; }
  });
  window.addEventListener('resize', resize);
  resize();
  function frame(time) { game.frame(time); requestAnimationFrame(frame); }
  requestAnimationFrame(frame);
  globalThis.lastStandGame = game;
})();
