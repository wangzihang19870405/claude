// 通知：Bark 推送到 iPhone + 本地 toast/震动。main 启动时调 init(cfg) 注入配置。
"use strict";

const LOG = require("../utils/logger");

let _cfg = { notify: {} };

function init(cfg) { _cfg = cfg || { notify: {} }; }

function push(title, body) {
  const n = _cfg.notify || {};
  if (n.barkKey && n.barkKey !== "YOUR_BARK_KEY") {
    const api = n.barkApi || "https://api.day.app";
    const url = api + "/" + encodeURIComponent(n.barkKey)
      + "/" + encodeURIComponent(title || "")
      + "/" + encodeURIComponent(body || "");
    try { http.get(url); } catch (e) { LOG.warn("Bark 推送失败: " + e); }
  } else {
    LOG.warn("未配置 BarkKey，仅本地通知: " + title + " | " + body);
  }
  try { toast((title || "") + ": " + (body || "")); } catch (e) { /* ignore */ }
}

function vibrate(ms) {
  try { device.vibrate(ms || 800); } catch (e) { /* ignore */ }
}

module.exports = { init, push, vibrate };
