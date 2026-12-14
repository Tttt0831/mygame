(function () {
  'use strict';
  const canvas = document.getElementById('game');
  const feedback = document.getElementById('feedback');
  let storage = null;
  try { storage = window.localStorage; } catch (_) { /* Private contexts can deny storage. */ }
  const game = new globalThis.LastStandRealm.Realm(canvas, storage);
  const { Music, sceneFor } = globalThis.LongNightMusic;
  const music = new Music();
  const muteButton = document.getElementById('mute-music');
  const volumeSlider = document.getElementById('music-volume');
  const musicKey = 'long-night.music';
  let preferences = null;
  try { preferences = JSON.parse(storage?.getItem(musicKey) || 'null'); } catch (_) { /* Use defaults. */ }
  let volume = Number.isFinite(preferences?.volume) && preferences.volume > 0 && preferences.volume <= 100
    ? preferences.volume : 45;
  let muted = preferences?.muted === true || preferences?.volume === 0;

  function showMusicState() {
    const playing = !muted && music.context?.state === 'running';
    muteButton.textContent = playing ? '♫ 静音' : '♫ 播放';
    muteButton.title = playing ? '音乐静音' : '播放音乐';
    muteButton.setAttribute('aria-label', muteButton.title);
    volumeSlider.value = muted ? 0 : volume;
  }

  function unlockMusic() {
    if (muted || !music.AudioContext || music.context?.state === 'running') return;
    music.unlock().then(showMusicState).catch(() => {
      muteButton.textContent = '♫ 重试';
      muteButton.title = '音乐未能启动，点击重试';
    });
  }

  function updateMusic() {
    music.volume = muted ? 0 : volume / 100;
    music.refresh();
    showMusicState();
    unlockMusic();
    try { storage?.setItem(musicKey, JSON.stringify({ volume, muted })); } catch (_) { /* Session only. */ }
  }
  music.volume = muted ? 0 : volume / 100;
  music.visible = !document.hidden;
  showMusicState();
  muteButton.parentElement.hidden = !music.AudioContext;
  muteButton.addEventListener('click', event => {
    muted = !muted && music.context?.state === 'running';
    updateMusic();
    if (event.detail) muteButton.blur();
  });
  volumeSlider.addEventListener('input', () => {
    muted = volumeSlider.valueAsNumber === 0;
    if (!muted) volume = volumeSlider.valueAsNumber;
    updateMusic();
  });
  volumeSlider.addEventListener('change', unlockMusic);
  volumeSlider.addEventListener('pointerup', () => volumeSlider.blur());
  document.addEventListener('visibilitychange', () => {
    music.visible = !document.hidden;
    music.refresh();
    if (music.visible && music.context) unlockMusic();
  });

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
    if (document.activeElement?.closest('.music-controls')) document.activeElement.blur();
    if (event.pointerType === 'mouse') unlockMusic();
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    const p = pos(event);
    game.pointerDown(p.x, p.y, event.pointerId, event.pointerType === 'touch', event.button);
  });
  canvas.addEventListener('pointermove', event => {
    const p = pos(event);
    game.pointerMove(p.x, p.y, event.pointerId, event.pointerType === 'touch');
  });
  canvas.addEventListener('pointerup', event => {
    if (event.pointerType !== 'mouse') unlockMusic();
    game.pointerUp(event.pointerId, event.pointerType === 'touch', false, event.button);
  });
  canvas.addEventListener('pointercancel', event => game.pointerUp(event.pointerId, event.pointerType === 'touch', true));
  canvas.addEventListener('pointerleave', () => { game.pointer.hover = false; });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  window.addEventListener('keydown', event => {
    if (event.target === volumeSlider && !['Tab', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.code) &&
        !event.code.startsWith('Arrow')) volumeSlider.blur();
    if (feedback?.open || document.activeElement?.matches('input, textarea, select') ||
        (['Enter', 'Space'].includes(event.code) && event.target.closest?.('a, button'))) return;
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.code === 'KeyZ' &&
        game.state === 'playing' && !game.modal) {
      event.preventDefault();
      if (!event.repeat) game.undoWalls();
      return;
    }
    if (event.code === 'Tab' && (event.shiftKey || !game.sidePanel || game.modal || game.state !== 'playing' ||
        event.target.closest?.('a, button'))) return;
    if (!event.repeat) unlockMusic();
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    if (!event.repeat) game.keyDown(event.code);
  });
  window.addEventListener('keyup', event => game.keyUp(event.code));
  feedback?.addEventListener('close', () => game.clearInput());
  window.addEventListener('blur', () => game.clearInput());
  window.addEventListener('resize', resize);
  resize();
  function frame(time) {
    game.frame(time);
    music.setScene(sceneFor(game), game.day, Boolean(feedback?.open || game.modal === 'pause' || game.modal === 'atlas'),
      game.state === 'playing' && !game.tutorial && game.phase === 'day' && game.phaseLeft <= 30);
    if (game.soundCue) {
      if (music.timer !== null) music.orchestra.cue(game.soundCue);
      game.soundCue = null;
    }
    if (game.sfx?.length) {
      if (music.timer !== null && game.state === 'playing' && !game.modal) for (const effect of game.sfx) globalThis.LongNightSfx.play(music.orchestra, effect);
      game.sfx.length = 0;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  globalThis.lastStandGame = game;
})();
