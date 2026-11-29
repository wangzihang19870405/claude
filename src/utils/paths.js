// 路径工具：入口脚本（src/main.js 或 scripts/probe.js）位于项目根的下一级，
// files.cwd() 返回脚本所在目录，故项目根 = 其父目录。
"use strict";

function root() { return files.join(files.cwd(), ".."); }
function resolve(rel) { return files.join(root(), rel); }

module.exports = { root, resolve };
