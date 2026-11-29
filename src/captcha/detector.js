// 验证码弹窗检测：模板匹配 captcha_popup.png；真机采集后可补 findColor/OCR 特征。
"use strict";

const IMG = require("../locator/image_match");
const LOG = require("../utils/logger");

function detect(ctx) {
  const cfg = ctx.config.templates || {};
  const screen = images.captureScreen();
  if (!screen) return false;
  if (cfg.captcha) {
    const path = files.join(ctx.rootDir, cfg.captcha);
    if (files.exists(path)) {
      const tpl = images.read(path);
      if (tpl) {
        const m = IMG.findTemplate(screen, tpl, 0.8);
        if (tpl.recycle) tpl.recycle();
        if (m) { LOG.warn("检测到验证码弹窗"); return true; }
      }
    }
  }
  // TODO: 真机采集验证码特征色/文字后，补 findColor 或 OCR（如用 paddle-ocr 模块）判断
  return false;
}

module.exports = { detect };
