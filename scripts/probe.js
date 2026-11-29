// 单步调试脚本：截图 / 点按 / 打开京东 / 试 deeplink / 找元素
// 在 AutoX.js 里直接运行，逐项验证环境是否就绪。
"use strict";

const PERMS = require("../src/device/perms");
const DEEPLINK = require("../src/flow/deeplink");
const IMG = require("../src/locator/image_match");
const COORDS = require("../src/locator/coords");
const LOG = require("../src/utils/logger");

const PKG = "com.360buy.jdmobile";

function main() {
  LOG.info("probe 启动，先检查权限");
  PERMS.ensurePerms();
  PERMS.ensureScreenCapture();

  // 1) 屏幕分辨率
  LOG.info("设备分辨率: " + device.width + "x" + device.height);
  LOG.info("归一化示例 (0.5, 0.88) -> " + JSON.stringify(COORDS.norm(0.5, 0.88)));

  // 2) 截图
  const shot = images.captureScreen();
  if (!shot) { LOG.error("截图失败，检查截屏权限"); return; }
  const out = "/sdcard/jd_probe_" + Date.now() + ".png";
  images.save(shot, out);
  LOG.info("已截图: " + out);

  // 3) 打开京东 App
  LOG.info("拉起京东 App: " + PKG);
  app.launch(PKG);
  sleep(3000);

  // 4) 试 deeplink（用一个占位 SKU，按需改成真实普通商品 SKU）
  const sku = "100012043978";
  LOG.info("试 deeplink sku=" + sku);
  DEEPLINK.openProduct(sku, "openapp.jdmobile://product?skuId={sku}", PKG);
  sleep(3000);

  // 5) 模板匹配示例（需先采集 buy_btn.png）
  const tpl = "../config/templates/buy_btn.png";
  const t = images.read(tpl);
  if (t) {
    const m = IMG.findTemplate(images.captureScreen(), t, 0.85);
    LOG.info("buy_btn 模板匹配: " + (m ? JSON.stringify(m) : "未找到"));
    if (t.recycle) t.recycle();
  } else {
    LOG.warn("未找到模板 " + tpl + "，跳过匹配（先采集模板）");
  }

  LOG.info("probe 完成");
}

main();
