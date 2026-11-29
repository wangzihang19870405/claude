// 对齐京东服务器时间：取响应头 Date（秒级），用 RTT/2 估算毫秒偏移，多采样取中位。
"use strict";

const LOG = require("../utils/logger");

function median(arr) {
  if (!arr.length) return 0;
  const a = arr.slice().sort((x, y) => x - y);
  return a[Math.floor(a.length / 2)];
}

// 单次采样：返回 offset = jdNow - localNow（ms），失败返回 null
function fetchOnce() {
  const t0 = Date.now();
  let res = null;
  try { res = http.request("https://api.m.jd.com/", { method: "HEAD" }); } catch (e) { res = null; }
  if (!res || !res.headers) {
    try { res = http.request("https://www.jd.com/", { method: "HEAD" }); } catch (e2) { res = null; }
  }
  if (!res || !res.headers) return null;
  const t1 = Date.now();
  let dateStr = res.headers["Date"] || res.headers["date"];
  if (!dateStr && typeof res.header === "function") dateStr = res.header("Date");
  if (!dateStr) return null;
  const jd = Date.parse(dateStr);
  if (isNaN(jd)) return null;
  return jd + (t1 - t0) / 2 - t1; // jd_now ≈ Date + RTT/2，offset = jd_now - local_now
}

function calibrate(samples) {
  samples = samples || 20;
  const offsets = [];
  for (let i = 0; i < samples; i++) {
    const o = fetchOnce();
    if (o !== null) offsets.push(o);
    sleep(50);
  }
  if (!offsets.length) {
    LOG.warn("时间校准全部失败，offset=0（退用本地时间，触发精度下降）");
    return 0;
  }
  const m = median(offsets);
  LOG.debug("校准采样 " + offsets.length + "/" + samples + "，中位偏移 " + m + "ms");
  return m;
}

function nowJd(offsetMs) { return Date.now() + (offsetMs || 0); }

module.exports = { calibrate, nowJd, median };
