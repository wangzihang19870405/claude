// 定点毫秒级触发：远时大块 sleep，近时 sleep(1)，末 50ms 自旋保精度。
"use strict";

function waitUntil(targetMs, offsetMs) {
  const now = () => Date.now() + (offsetMs || 0);
  let remain;
  while ((remain = targetMs - now()) > 1000) sleep(Math.min(remain - 200, 1000)); // 远：最多 1s 一睡
  while ((remain = targetMs - now()) > 50) sleep(1);                              // 近：1ms 一睡
  while (now() < targetMs) { /* 末段自旋 */ }
}

module.exports = { waitUntil };
