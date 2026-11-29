// 结构化日志，带毫秒时间戳，便于复盘各步耗时与瓶颈。
"use strict";

function pad(n) { return n < 10 ? "0" + n : "" + n; }
function pad3(n) { return n < 10 ? "00" + n : (n < 100 ? "0" + n : "" + n); }
function ts() {
  const d = new Date();
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate())
    + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds())
    + "." + pad3(d.getMilliseconds());
}
function log(level, msg) { console.log("[" + ts() + "][" + level + "] " + msg); }

module.exports = {
  info: m => log("INFO", m),
  warn: m => log("WARN", m),
  error: m => log("ERROR", m),
  debug: m => log("DEBUG", m),
};
