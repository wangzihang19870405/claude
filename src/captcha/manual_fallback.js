// 半自动降级（主推路径）：检测到验证码 → Bark 推 iPhone + 手机震动 → 阻塞轮询弹窗消失 → 用户在 V20 手动过后脚本续跑。
"use strict";

const NOTIFY = require("../notify/notifier");
const DETECTOR = require("./detector");
const LOG = require("../utils/logger");

function notifyAndWait(ctx, timeoutMs) {
  timeoutMs = timeoutMs || 180000;
  LOG.warn("进入半自动降级：通知用户手动过验证码");
  NOTIFY.push("茅台验证码已弹出", "请到 V20 手动完成验证码，脚本将自动续跑");
  NOTIFY.vibrate(1000);
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (!DETECTOR.detect(ctx)) {
      LOG.info("验证码已消失（用户已通过），续跑");
      return true;
    }
    sleep(500);
  }
  LOG.error("验证码等待超时（" + timeoutMs + "ms）");
  return false;
}

module.exports = { notifyAndWait };
