// 抢购各步骤动作。每步带重试与日志。
"use strict";

const DEEPLINK = require("./deeplink");
const TRIGGER = require("../timing/trigger");
const FINDER = require("../locator/finder");
const HUMANIZE = require("../humanize/jitter");
const CAPTCHA = require("../captcha/detector");
const SOLVER = require("../captcha/solver");
const MANUAL = require("../captcha/manual_fallback");
const LOG = require("../utils/logger");

function openPage(ctx) {
  const p = ctx.config.product;
  LOG.info("开页: sku=" + p.sku);
  DEEPLINK.openProduct(p.sku, p.deeplink, p.bundle);
  sleep(1500); // 等商品页加载
}

function waitOpen(ctx) {
  LOG.info("预定位完成，等待开抢 @ " + new Date(ctx.fireMs).toISOString());
  TRIGGER.waitUntil(ctx.fireMs, ctx.offsetMs);
  LOG.info("开抢时刻到达");
}

function tapBuy(ctx) {
  const maxRetry = (ctx.config.flow || {}).maxRetry || 3;
  const inter = (ctx.config.humanize || {}).interDelay || [80, 250];
  const sigma = (ctx.config.humanize || {}).jitterSigma;
  for (let i = 0; i < maxRetry; i++) {
    const pt = FINDER.findBuyButton(ctx);
    if (!pt) { LOG.warn("未找到抢购按钮，重试 " + (i + 1) + "/" + maxRetry); sleep(300); continue; }
    const c = HUMANIZE.jitter(pt[0], pt[1], sigma);
    LOG.info("点抢购按钮 @ " + JSON.stringify(c));
    click(c[0], c[1]);
    HUMANIZE.sleepRandom(inter);
    return true;
  }
  LOG.error("抢购按钮重试 " + maxRetry + " 次未命中");
  return false;
}

function handleCaptcha(ctx) {
  let attempts = 0;
  while (CAPTCHA.detect(ctx) && attempts < 3) {
    LOG.warn("检测到验证码，尝试自动过 (attempt " + (attempts + 1) + "/3)");
    SOLVER.trySolve(ctx);
    sleep(1000);
    if (!CAPTCHA.detect(ctx)) return true;
    // 自动过失败 → 半自动降级：推送+震动，等人手动过
    MANUAL.notifyAndWait(ctx, 180000);
    if (!CAPTCHA.detect(ctx)) return true;
    attempts++;
  }
  return !CAPTCHA.detect(ctx);
}

function chooseAddr(ctx) {
  // 京东结算页通常默认地址已选；如出现地址选择弹窗需真机适配。
  // TODO: 若检测到"选择地址"弹窗，点默认地址后再提交。
  sleep(800);
  return true;
}

function submit(ctx) {
  const stop = (ctx.config.flow || {}).submitStopBeforePay;
  const pt = FINDER.findSubmitButton(ctx);
  if (!pt) { LOG.warn("未找到提交订单按钮"); return false; }
  if (stop) {
    LOG.info("演练模式：已定位提交订单按钮 @ " + JSON.stringify(pt) + "，未点击（不真支付）");
    return false;
  }
  const c = HUMANIZE.jitter(pt[0], pt[1], (ctx.config.humanize || {}).jitterSigma);
  LOG.info("点提交订单 @ " + JSON.stringify(c));
  click(c[0], c[1]);
  HUMANIZE.sleepRandom((ctx.config.humanize || {}).interDelay || [80, 250]);
  return true;
}

module.exports = { openPage, waitOpen, tapBuy, handleCaptcha, chooseAddr, submit };
