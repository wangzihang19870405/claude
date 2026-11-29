// 抢购状态机：IDLE → OPEN_PAGE → WAIT_OPEN → TAP_BUY → CAPTCHA → CHOOSE_ADDR → SUBMIT → DONE/FAILED
"use strict";

const STEPS = require("./steps");
const LOG = require("../utils/logger");

function run(ctx) {
  STEPS.openPage(ctx);        // 预定位商品页
  STEPS.waitOpen(ctx);        // 等开抢

  if (!STEPS.tapBuy(ctx)) return { ok: false, reason: "未点到抢购按钮" };
  STEPS.handleCaptcha(ctx);   // 验证码：自动过 or 半自动降级
  STEPS.chooseAddr(ctx);
  const submitted = STEPS.submit(ctx);

  if ((ctx.config.flow || {}).submitStopBeforePay) {
    return { ok: false, drill: true, reason: "演练模式停在提交订单页（未支付）" };
  }
  return { ok: submitted, reason: submitted ? "已提交订单" : "提交失败" };
}

module.exports = { run };
