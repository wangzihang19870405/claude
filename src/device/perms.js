// 权限检查与申请：无障碍服务（点按京东 App 内部）、悬浮窗、截屏/MediaProjection。
"use strict";

const LOG = require("../utils/logger");

function ensurePerms() {
  if (!auto.service) {
    toast("请在弹出页面开启 AutoX.js 无障碍服务后回到脚本");
    try { auto.open(); } catch (e) { LOG.warn("auto.open 不可用: " + e); }
    try { auto.waitFor(); } catch (e) { LOG.warn("auto.waitFor 不可用或超时: " + e); }
    if (!auto.service) LOG.error("无障碍服务未开启，无法点按 App 内部");
  }
  if (!floaty.checkPermission()) {
    toast("请授予悬浮窗权限");
    try { floaty.requestPermission(); } catch (e) { LOG.warn("floaty.requestPermission: " + e); }
  }
  LOG.info("权限: 无障碍=" + !!auto.service + " 悬浮窗=" + floaty.checkPermission());
}

let _screenReady = false;
// 截屏权限必须在主线程申请；首次会弹系统确认框。
function ensureScreenCapture() {
  if (_screenReady) return true;
  let ok = false;
  try { ok = images.requestScreenCapture(false); } catch (e) { LOG.warn("requestScreenCapture: " + e); }
  _screenReady = !!ok;
  LOG.info("截屏权限: " + _screenReady);
  return _screenReady;
}

module.exports = { ensurePerms, ensureScreenCapture };
