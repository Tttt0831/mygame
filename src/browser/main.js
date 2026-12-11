(function () {
  'use strict';
  const canvas = document.getElementById('game');
  const feedback = document.getElementById('feedback');
  let storage = null;
  try { storage = window.localStorage; } catch (_) { /* Private contexts can deny storage. */ }
  const game = new globalThis.LastStandRealm.Realm(canvas, storage);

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
  canvas.addEventListener('pointerup', event => game.pointerUp(event.pointerId, event.pointerType === 'touch', false, event.button));
  canvas.addEventListener('pointercancel', event => game.pointerUp(event.pointerId, event.pointerType === 'touch', true));
  canvas.addEventListener('pointerleave', () => { game.pointer.hover = false; });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  window.addEventListener('keydown', event => {
    if (feedback?.open || event.target.closest?.('input, textarea, select') ||
        (['Enter', 'Space'].includes(event.code) && event.target.closest?.('a, button'))) return;
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    if (!event.repeat) game.keyDown(event.code);
  });
  window.addEventListener('keyup', event => game.keyUp(event.code));
  feedback?.addEventListener('close', () => game.clearInput());
  window.addEventListener('blur', () => game.clearInput());
  window.addEventListener('resize', resize);
  resize();
  function frame(time) { game.frame(time); requestAnimationFrame(frame); }
  requestAnimationFrame(frame);
  globalThis.lastStandGame = game;
})();
