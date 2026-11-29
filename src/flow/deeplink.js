// 用 deeplink 直开京东商品页；失败退路：launch App 后走搜索/预约入口（需真机适配）。
"use strict";

const LOG = require("../utils/logger");

function openProduct(sku, deeplinkTpl, bundle) {
  const url = (deeplinkTpl || "openapp.jdmobile://product?skuId={sku}").replace("{sku}", String(sku));
  let ok = false;
  try { app.startActivity({ data: url }); ok = true; } catch (e) {
    LOG.warn("deeplink startActivity 失败: " + e + "，尝试 openUrl");
    try { app.openUrl(url); ok = true; } catch (e2) { LOG.warn("openUrl 失败: " + e2); }
  }
  if (!ok) {
    LOG.warn("deeplink 均失败，退路：launch App " + bundle);
    try { app.launch(bundle); } catch (e3) { LOG.error("launch 失败: " + e3); }
  }
  return ok;
}

module.exports = { openProduct };
