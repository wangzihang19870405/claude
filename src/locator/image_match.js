// 图像模板匹配 + 颜色查找（封装 AutoX.js images API）。
"use strict";

// 模板匹配，返回 {x,y,w,h}（匹配区域左上角与模板尺寸），未命中 null
function findTemplate(screen, tpl, threshold, region) {
  const opt = { threshold: threshold || 0.85 };
  if (region && region.length === 4) opt.region = region;
  const m = images.findImage(screen, tpl, opt);
  if (!m) return null;
  let w = 0, h = 0;
  try { w = tpl.getWidth(); h = tpl.getHeight(); } catch (e) { /* ignore */ }
  return { x: m.x, y: m.y, w: w, h: h };
}

// 颜色查找，返回 {x,y} 或 null。color 形如 "#FF2741"
function findColorEq(screen, color, region, threshold) {
  const opt = { threshold: threshold == null ? 20 : threshold };
  if (region && region.length === 4) opt.region = region;
  const c = images.findColor(screen, color, opt);
  return c ? { x: c.x, y: c.y } : null;
}

module.exports = { findTemplate, findColorEq };
