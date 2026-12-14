(function (root) {
  'use strict';

  // Hit feel (2026-12-14): screen shake, a short hit stop and positional sound cues. The simulation only
  // records them here; the frame loop spends the shake and the stop in real time, and the browser plays
  // the queued sounds, so tests and replays keep the same timing.
  const { clamp, distance } = root.LastStandMap;
  const GAP = { hit: 0.05, shot: 0.07, kill: 0.06, bow: 0.09, wood: 0.08, stone: 0.08, crash: 0.12, boom: 0.1, slam: 0.2, hurt: 0.25, thud: 0.2, roar: 1, coin: 0.05, gold: 0.08 };
  const HEARING = 900;

  function viewCentre(game) {
    return game.camera ? { x: game.camera.x + 480, y: game.camera.y + 300 } : null;
  }

  function sound(game, kind, at, level = 1) {
    const sfx = game.sfx || (game.sfx = []);
    const last = game.sfxAt || (game.sfxAt = {});
    if (sfx.length >= 12 || game.clock - (last[kind] ?? -9) < (GAP[kind] || 0.05)) return;
    const centre = viewCentre(game);
    let pan = 0;
    if (at && centre) {
      const d = distance(at, centre);
      if (d > HEARING) return;
      level *= 1 - 0.8 * d / HEARING;
      pan = clamp((at.x - centre.x) / 520, -1, 1);
    }
    last[kind] = game.clock;
    sfx.push({ kind, pan, level });
  }

  // trauma adds up to 1; the frame loop squares it, so small knocks stay small
  function shake(game, amount, at) {
    const centre = viewCentre(game);
    if (at && centre) amount *= clamp(1.25 - distance(at, centre) / 600, 0, 1);
    if (amount > 0.01) game.shake = Math.min(1, (game.shake || 0) + amount);
  }

  function stop(game, seconds) { game.hitStop = Math.max(game.hitStop || 0, Math.min(0.3, seconds)); }

  // a big blow: all three at once
  function blow(game, at, amount, pause, kind) {
    shake(game, amount, at);
    if (pause) stop(game, pause);
    if (kind) sound(game, kind, at);
  }

  root.LongNightImpact = { sound, shake, stop, blow };
})(globalThis);
