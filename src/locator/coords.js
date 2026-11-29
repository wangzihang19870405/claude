// 归一化坐标：按 device.width/height 自适应（V20 基准 1080×2310，配置用相对比例存）。
"use strict";

function norm(relX, relY) {
  return [Math.round(relX * device.width), Math.round(relY * device.height)];
}

module.exports = { norm };
