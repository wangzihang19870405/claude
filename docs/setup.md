# AutoX.js 安装与权限配置（荣耀 V20）

## 1. 安装 AutoX.js
- 下载 APK：GitHub 仓库 `kkevsekk1/AutoX` 的 Releases 页，取最新版 APK（v6.x）。
- V20 允许"安装未知来源应用"，装好 AutoX.js。
- （可选）电脑装 VSCode + "AutoX.js" 插件，可 USB/WiFi 同步脚本到手机，便于开发。

## 2. 授予权限（关键，缺一不可）
打开 AutoX.js → 侧栏 → 应用管理/设置，逐项开启：

1. **无障碍服务**：设置→辅助功能→无障碍→AutoX.js（开启）。脚本靠它点按京东 App 内部。
2. **悬浮窗权限**：设置→应用→AutoX.js→显示在其他应用上层（开启）。用于浮动提示。
3. **截屏/MediaProjection**：首次运行脚本调用 `images.requestScreenCapture()` 时会弹窗，点"允许"。
4. **保持亮屏**：脚本会用 `device.keepScreenOn()`，无需手动设；但建议抢购时插充电器。
5. **省电白名单/后台运行**：设置→电池→AutoX.js→不受限制（否则系统杀后台，抢购时脚本可能被冻）。
6. **存储权限**：用于读写模板与日志。

## 3. 导入本项目
- 方式一：USB 把整个 `JD/` 目录拷到手机 `内部存储/脚本/` 或 AutoX.js 工作目录，AutoX.js 里"导入"。
- 方式二：VSCode AutoX.js 插件，按 `Ctrl+Shift+P` → "AutoX.js: 运行/保存到设备"。

## 4. 真机校准（导入后）
- 跑 `scripts/probe.js`：确认能截图、点按、打开京东 App。
- 试 deeplink 直开商品页，确认 `config.json` 里 `deeplink` 的参数名（`skuId`）当前有效；
  若失效，退路是 `app.launch("com.360buy.jdmobile")` 后走搜索/我的预约入口（改 `src/flow/deeplink.js`）。
- 采集按钮截图模板放入 `config/templates/`（见该目录 README）。

## 5. 演练（务必先用小号 + 普通商品）
- 编辑 `config/config.json`：填一个有库存的普通商品 SKU、近期开抢时间、Bark key。
- 跑 `src/main.js`，确认全流程能走到"提交订单"页（`submitStopBeforePay: true` 会停在支付前）。
- 验证码半自动演练：触发验证码→Bark 推送+震动→手动过→脚本续跑。
- 连续多日小号演练，观察是否触发京东风控（限购/验证码频繁/账号异常）。无异常再上茅台。
