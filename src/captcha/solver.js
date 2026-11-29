// best-effort 滑块自动过：定位手柄 + 估算缺口 + 拟人滑动。
// 诚实预期：对京东 2025 升级后的不规则滑块/旋转/点选，自动过率很低。
// 真正可靠的是半自动降级（manual_fallback）。此处仅作尝试，需真机采集后替换占位坐标。
"use strict";

const LOG = require("../utils/logger");
const GESTURE = require("../humanize/gesture");

function trySolve(ctx) {
  const screen = images.captureScreen();
  if (!screen) return false;
  // 占位：滑块手柄通常在弹窗底部偏左；缺口在拼图区。
  // TODO: 真机用 findColor/findImage 定位手柄与缺口后替换以下坐标
  const handle = [Math.round(device.width * 0.20), Math.round(device.height * 0.75)];
  const gap = [Math.round(device.width * 0.55), Math.round(device.height * 0.55)];
  LOG.warn("尝试自动过滑块（成功率低，占位坐标）");
  GESTURE.humanSwipe(handle[0], handle[1], gap[0], gap[1], { duration: 900 });
  sleep(800);
  return true; // 表示"已尝试"；是否真过由调用方 detector 复检
}

module.exports = { trySolve };
