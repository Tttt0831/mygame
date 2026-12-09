(function (root) {
  'use strict';
  root.startLastStandWeChat = function (canvas, wx) {
    const game = new root.LastStandCampaign.Campaign(canvas);
    game.touchMode = true;
    const info = wx.getSystemInfoSync();
    const ratio = Math.min(info.pixelRatio || 1, 2);
    game.resize(info.windowWidth * ratio, info.windowHeight * ratio);

    function eachTouch(event, callback) {
      for (const touch of event.changedTouches || []) {
        const p = game.point(touch.clientX * ratio, touch.clientY * ratio);
        callback(touch.identifier, p);
      }
    }
    wx.onTouchStart(event => eachTouch(event, (id, p) => game.pointerDown(p.x, p.y, id, true, 0)));
    wx.onTouchMove(event => eachTouch(event, (id, p) => game.pointerMove(p.x, p.y, id, true)));
    wx.onTouchEnd(event => eachTouch(event, id => game.pointerUp(id, true)));
    wx.onTouchCancel(event => eachTouch(event, id => game.pointerUp(id, true)));
    if (wx.onHide) wx.onHide(() => game.clearInput());
    if (wx.onWindowResize) wx.onWindowResize(size => {
      const w = size.windowWidth || size.size && size.size.windowWidth || info.windowWidth;
      const h = size.windowHeight || size.size && size.size.windowHeight || info.windowHeight;
      game.resize(w * ratio, h * ratio);
    });
    function frame(time) { game.frame(time); canvas.requestAnimationFrame(frame); }
    canvas.requestAnimationFrame(frame);
    root.lastStandGame = game;
  };
})(globalThis);
