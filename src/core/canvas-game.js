(function (root) {
  'use strict';

  const W = 960, H = 600;

  class CanvasGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.view = { scale: 1, ox: 0, oy: 0 };
      this.keys = new Set();
      this.pointer = { x: 700, y: 300, down: false, used: false, hover: false };
      this.joy = null;
      this.fireTouch = null;
      this.touchMode = false;
      this.last = 0;
      this.clock = 0;
    }

    resize(width, height) {
      this.canvas.width = Math.max(1, Math.floor(width));
      this.canvas.height = Math.max(1, Math.floor(height));
      const scale = Math.min(this.canvas.width / W, this.canvas.height / H);
      this.view = { scale, ox: (this.canvas.width - W * scale) / 2, oy: (this.canvas.height - H * scale) / 2 };
    }

    point(x, y) {
      return { x: (x - this.view.ox) / this.view.scale, y: (y - this.view.oy) / this.view.scale };
    }

    notice(message) { this.message = message; this.messageTimer = 1.6; }

    pointerMove(x, y, id, touch) {
      if (touch && this.joy && this.joy.id === id) {
        this.joy.x = x; this.joy.y = y;
      } else if (!touch) {
        this.pointer.x = x; this.pointer.y = y;
        this.pointer.used = true;
        this.pointer.hover = true;
      }
    }

    pointerUp(id, touch) {
      if (touch) {
        if (this.joy && this.joy.id === id) this.joy = null;
        if (this.fireTouch === id) this.fireTouch = null;
      } else {
        this.pointer.down = false;
      }
    }

    text(str, x, y, size, color, align, weight) {
      const c = this.ctx;
      c.font = (weight || '600') + ' ' + size + 'px system-ui, Microsoft YaHei, sans-serif';
      c.textAlign = align || 'left'; c.textBaseline = 'middle';
      c.fillStyle = color; c.fillText(str, x, y);
    }

    drawTouch(showCombat) {
      const { clamp } = root.LastStandMap;
      const c = this.ctx;
      c.globalAlpha = 0.86;
      const bx = this.joy ? this.joy.baseX : 121, by = this.joy ? this.joy.baseY : 443;
      c.fillStyle = '#14252dc7'; c.strokeStyle = this.galloping ? '#ebcb87' : '#7caaa7'; c.lineWidth = 2;
      c.beginPath(); c.arc(bx, by, 52, 0, 7); c.fill(); c.stroke();
      const jx = this.joy ? clamp(this.joy.x - bx, -39, 39) : 0;
      const jy = this.joy ? clamp(this.joy.y - by, -39, 39) : 0;
      c.fillStyle = '#80bcb4'; c.beginPath(); c.arc(bx + jx, by + jy, 22, 0, 7); c.fill();
      if (this.joy && this.hasMount) this.text(this.galloping ? '疾驰' : '向外推可疾驰', bx, by + 63, 11, '#f6e1af', 'center');
      if (showCombat) {
        c.fillStyle = this.fireTouch !== null ? '#bc7351' : '#6a4137'; c.strokeStyle = '#f2b48a';
        c.beginPath(); c.arc(861, 482, 50, 0, 7); c.fill(); c.stroke();
        this.text('攻击', 861, 482, 17, '#fff4e6', 'center', '700');
        c.fillStyle = '#31535a'; c.strokeStyle = '#91c5b8';
        c.beginPath(); c.arc(756, 482, 39, 0, 7); c.fill(); c.stroke();
        this.text('放墙', 756, 482, 13, '#ecf6eb', 'center', '700');
      }
      c.globalAlpha = 1;
    }

    frame(time) {
      const dt = this.last ? Math.min((time - this.last) / 1000, 0.05) : 0;
      this.last = time;
      // hit feel runs on real time: a hit stop holds the simulation for a beat, the shake fades away
      this.feelClock = (this.feelClock || 0) + dt;
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 1.6);
      if (this.hitStop > 0) this.hitStop = Math.max(0, this.hitStop - dt);
      else this.update(dt);
      this.draw();
    }
  }

  root.LastStand = { CanvasGame };
})(globalThis);
