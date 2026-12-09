(function (root) {
  'use strict';

  const { distance } = root.LastStandMap;
  const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

  function closest(point, items, valid = () => true) {
    let result = null, best = Infinity;
    for (const item of items) {
      const d = distance(point, item);
      if (d < best && valid(item, d)) { result = item; best = d; }
    }
    return result;
  }

  root.LongNightGeometry = { angleTo, closest };
})(globalThis);
