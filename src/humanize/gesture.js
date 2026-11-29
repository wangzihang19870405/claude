// 拟人化滑动：贝塞尔路径 + 多点 gesture 近似"先快后慢"，模拟人拖滑块。
"use strict";

// 二次贝塞尔采样 n 段，控制点带随机偏移，模拟人手弧线
function bezierPath(x1, y1, x2, y2, n) {
  const cx = (x1 + x2) / 2 + (Math.random() * 40 - 20);
  const cy = (y1 + y2) / 2 + (Math.random() * 40 - 20);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2;
    const y = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2;
    pts.push([Math.round(x), Math.round(y)]);
  }
  return pts;
}

// gesture(durationMs, [x,y], [x,y], ...) 沿路径滑动
function humanSwipe(x1, y1, x2, y2, opts) {
  opts = opts || {};
  const n = opts.segments || 6;
  const dur = opts.duration || (600 + Math.floor(Math.random() * 600)); // 600~1200ms
  const pts = bezierPath(x1, y1, x2, y2, n);
  gesture.apply(null, [dur].concat(pts));
}

module.exports = { bezierPath, humanSwipe };
