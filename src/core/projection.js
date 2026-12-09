(function (root) {
  'use strict';

  const CENTER_X = 480, VIEW_Y = 324, WORLD_Y = 300;
  const DEPTH_SCALE = 0.73;
  const SHOT_HEIGHT = 20;
  const TAU = Math.PI * 2;

  function widthScale(worldY) {
    return 0.92 + (worldY - WORLD_Y) * 0.00032;
  }

  function project(x, y, height = 0) {
    return { x: CENTER_X + (x - CENTER_X) * widthScale(y), y: VIEW_Y + (y - WORLD_Y) * DEPTH_SCALE - height };
  }

  function unproject(x, y, height = 0) {
    const worldY = WORLD_Y + (y - VIEW_Y + height) / DEPTH_SCALE;
    return { x: CENTER_X + (x - CENTER_X) / widthScale(worldY), y: worldY };
  }

  function polygon(c, points, fill, stroke) {
    c.beginPath();
    c.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) c.lineTo(points[i].x, points[i].y);
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
  }

  function corners(x, y, w, d, z) {
    return [project(x, y, z), project(x + w, y, z), project(x + w, y + d, z), project(x, y + d, z)];
  }

  function plane(c, x, y, w, d, z, fill, stroke) {
    polygon(c, corners(x, y, w, d, z), fill, stroke);
  }

  function line(c, a, b, color, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  }

  function ellipse(c, x, y, rx, ry, fill, stroke) {
    c.save(); c.translate(x, y); c.scale(rx, ry);
    c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.restore();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
  }

  root.LastStandArena = { project, unproject, SHOT_HEIGHT, plane, line, ellipse };
})(globalThis);
