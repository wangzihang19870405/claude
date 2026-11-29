// 统一元素定位：图像模板 → 颜色查找 → 归一化坐标兜底。
"use strict";

const IMG = require("./image_match");
const COORDS = require("./coords");
const LOG = require("../utils/logger");

function capture() {
  const s = images.captureScreen();
  if (!s) LOG.warn("截图失败");
  return s;
}

// opts: { template(相对root路径), color, region[x,y,w,h], threshold, colorThreshold, fallback[relX,relY] }
function findButton(ctx, opts) {
  const screen = capture();
  if (!screen) return opts.fallback ? COORDS.norm(opts.fallback[0], opts.fallback[1]) : null;

  // 1) 模板匹配
  if (opts.template) {
    const tplPath = files.join(ctx.rootDir, opts.template);
    if (files.exists(tplPath)) {
      const tpl = images.read(tplPath);
      if (tpl) {
        const m = IMG.findTemplate(screen, tpl, opts.threshold || 0.85, opts.region);
        if (m) {
          const center = [m.x + m.w / 2, m.y + m.h / 2];
          if (tpl.recycle) tpl.recycle();
          LOG.debug("模板命中 " + opts.template + " @ " + JSON.stringify(center));
          return center;
        }
        if (tpl.recycle) tpl.recycle();
      }
    }
  }
  // 2) 颜色查找
  if (opts.color) {
    const c = IMG.findColorEq(screen, opts.color, opts.region, opts.colorThreshold);
    if (c) { LOG.debug("颜色命中 " + opts.color + " @ " + JSON.stringify(c)); return [c.x, c.y]; }
  }
  // 3) 坐标兜底
  if (opts.fallback) {
    const fb = COORDS.norm(opts.fallback[0], opts.fallback[1]);
    LOG.debug("定位退化到兜底坐标 " + JSON.stringify(fb));
    return fb;
  }
  return null;
}

function findBuyButton(ctx) {
  const f = ctx.config.flow || {};
  const t = ctx.config.templates || {};
  return findButton(ctx, {
    template: t.buyBtn,
    color: f.buyButtonColor,
    region: f.buyButtonRegion,
    threshold: 0.85,
    fallback: [0.5, 0.88],
  });
}

function findSubmitButton(ctx) {
  const t = ctx.config.templates || {};
  return findButton(ctx, {
    template: t.submit,
    color: "#FF2741",
    region: [0, Math.round(device.height * 0.82), device.width, Math.round(device.height * 0.18)],
    threshold: 0.85,
    fallback: [0.5, 0.95],
  });
}

module.exports = { findButton, findBuyButton, findSubmitButton };
