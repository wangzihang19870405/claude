// 入口：读配置 → 检查权限 → 校准京东时间 → 保持亮屏 → 运行抢购状态机 → 推送结果。
"use strict";

const PERMS = require("./device/perms");
const SYNC = require("./timing/time_sync");
const SM = require("./flow/state_machine");
const NOTIFY = require("./notify/notifier");
const LOG = require("./utils/logger");
const PATHS = require("./utils/paths");

function loadConfig() {
  const p = PATHS.resolve("config/config.json");
  if (!files.exists(p)) { LOG.error("找不到配置文件: " + p); exit(); }
  return JSON.parse(files.read(p));
}

function main() {
  LOG.info("=== 京东定点抢购启动 ===");
  const cfg = loadConfig();
  NOTIFY.init(cfg); // 注入配置，供 Bark 推送读取 key

  const openMs = Date.parse(cfg.timing.openAt);
  if (isNaN(openMs)) { LOG.error("openAt 解析失败: " + cfg.timing.openAt); return; }

  const ctx = {
    config: cfg,
    rootDir: PATHS.root(),
    offsetMs: 0,
    openMs: openMs,
    fireMs: openMs - (cfg.timing.preOpenMs || 0), // preOpenMs 正数=提前触发
    result: null,
  };

  LOG.info("检查权限");
  PERMS.ensurePerms();
  PERMS.ensureScreenCapture();
  device.keepScreenOn(3600 * 1000);

  LOG.info("校准京东服务器时间");
  ctx.offsetMs = SYNC.calibrate(cfg.timing.calibrateSamples || 20);
  LOG.info("本地->京东 偏移: " + ctx.offsetMs + " ms");
  LOG.info("开抢(JD): " + new Date(ctx.openMs).toISOString() + " | 触发提前量: " + (cfg.timing.preOpenMs || 0) + "ms");

  NOTIFY.push("抢购任务就绪", "SKU " + cfg.product.sku + " @ " + cfg.timing.openAt);

  // 状态机内部：先开页预定位 → 等开抢 → 点按 → 验证码 → 选地址 → 提交
  try {
    ctx.result = SM.run(ctx);
  } catch (e) {
    LOG.error("抢购流程异常: " + e);
    ctx.result = { ok: false, reason: "异常: " + e };
  }

  const ok = ctx.result && ctx.result.ok;
  LOG.info("结果: " + (ok ? "成功" : "失败 " + JSON.stringify(ctx.result)));
  NOTIFY.push(ok ? "抢购成功" : "抢购失败", JSON.stringify(ctx.result || {}));
  device.cancelKeepScreenOn();
}

main();
