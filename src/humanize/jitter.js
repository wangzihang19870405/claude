// 拟人化：点击坐标高斯抖动 + 操作间随机延迟，避免轨迹过于规整被风控建模。
"use strict";

function gaussian(sigma) {
  // Box-Muller 变换
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function jitter(x, y, sigma) {
  sigma = sigma == null ? 3 : sigma;
  return [Math.round(x + gaussian(sigma)), Math.round(y + gaussian(sigma))];
}

function randomDelay(range) {
  const lo = range[0], hi = range[1];
  return Math.floor(lo + Math.random() * (hi - lo));
}

function sleepRandom(range) { sleep(randomDelay(range)); }

module.exports = { gaussian, jitter, randomDelay, sleepRandom };
