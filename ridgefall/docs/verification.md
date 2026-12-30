# 《越岭行动》1.0.0 测试记录

测试在一台 Apple Silicon Mac 上完成。环境为 macOS 26.2、Node.js 24.18.0、Chrome 159、Playwright 1.59.1 和 Playwright WebKit。单人测试用本地文件，双人测试用临时的本机回环地址。测试时没有架设公网服务。

## 模拟和完整对局

| 检查 | 方法和结果 |
| --- | --- |
| 规则和回归 | `npm test` 的 24 项断言场景全部通过。涵盖桥边寻路、相机投影、队伍权限、资源、增援、工事、补给车、掩体、救护、烟幕、房屋驻防、登车、地道、占点、无人机、编队朝向、静默、返补与读档 |
| 批量结算 | `node tests/balance.mjs 12` 在三张地图和四种模式上各跑 12 轮，144 场全部结算。前线争夺、基地突袭和坚守防线中玩家未下令，战地观摩由两方电脑对战。该检查只衡量能否结束及数据是否有效 |
| 行进检查 | `node tests/motion.mjs 21` 跑 252 场，抽样跟踪 15,952 个单位，未发现满足连续停滞 14 秒判据的记录。每 2 秒采样一次，排除交战、救援、施工、驻扎、抵近终点等情形。该组用例与结算检查有重合 |
| 完整任务 | `node tests/operations.mjs` 在新兵难度按正常指令和预算分别打赢三张图的坚守防线和基地突袭。连续模拟一次，再每隔 15 秒用 JSON 重载，累计 102 次。六组对照的胜方、结算时间、胜因、波次、双方统计均一致 |

| 地图 | 守完第六波 | 攻破敌指挥部 |
| --- | ---: | ---: |
| 松河谷地 | 461 秒 | 76.4 秒 |
| 霜港工区 | 462 秒 | 81.7 秒 |
| 日落盐原 | 432 秒 | 67.6 秒 |

## 浏览器与输入

- 正式版在 Chrome 中通过本地文件进入，测试设置、框选、编号编队、工事拖动、招募和取消、支援、暂停、存档、刷新恢复、重新部署和切换地图。测试没有发现外部请求或页面脚本错误。WebKit 也完成了这组交互检查。
- Chrome 正式版通过鼠标键盘完整打完两局。松河谷地以 157 比 240 失利后重新部署。日落盐原以 240 比 102 获胜后返回主菜单，已结算的存档不再显示。实时输入时刻会影响实际比分。
- 桌面与模拟触屏都能完成六步演练并返回菜单，原有单人存档的内容保持不变。另测了手机竖屏、横屏、平板和桌面尺寸下的布局、触屏下令、双指缩放和恢复进度。单独检查了鼠标右键拖动五支分队与触屏拖动推进时的方向、目标点和相机位置。
- [主菜单](screens/menu.jpg) · [拖动部署](screens/formation.jpg) · [桥头交战](screens/bridge.jpg) · [触屏演练](screens/phone.jpg)
- [实机预览](https://github.com/lamp-cat/ridgefall/releases/download/v1.0.0/ridgefall-preview.mp4) 使用游戏本身的渲染与声音逻辑，以脚本下令、移动镜头并剪接三张地图的不同时间段。视频长 33 秒，1280 × 720，30 帧每秒，H.264 视频和 AAC 立体声。检查了 990 帧的解码与音量，并抽查各段画面。

## 双人联机

两个独立的 Chrome 浏览器会话分别测试了对战、合作、布阵、招募、侦察和退出房间。开发版对比了第 37 个模拟步的完整世界状态，两端一致。正式打包的服务也通过了创建房间、加入、对战与合作测试。

跨浏览器测试在同一台 Mac 上使用 Chrome 和 WebKit，持续到第 901 个模拟步，约 90 秒。双方下达移动、招募、侦察和巡飞无人机指令。在第 32、92、149、247、393、602、901 步，对照随机数状态、信标归属、统计、取整后的资源、单位状态及损毁物体，七次均一致。位置按 0.01 米、生命值按整数比较。

尚未在两台实体设备间、真实手机上或弱网环境中测试。WebKit 自动化覆盖浏览器引擎，无法代表所有 Safari 版本。游戏只支持可信局域网内的两个连接，没有公网匹配、联机读档或断线续局。

## 如何复查

在项目根目录运行以下命令。纯模拟测试无需启动浏览器。交互测试需要已安装 Chrome。WebKit 由 Playwright 单独安装。

```sh
npm ci
npm run build
node tools/build.mjs --test
npm test
node tests/operations.mjs
node tests/balance.mjs 12
node tests/motion.mjs 21
npm run qa
node tests/victory.mjs
node tests/training.mjs
node tests/training.mjs --touch
node tests/responsive.mjs
node tests/formation.mjs
node tests/network.mjs
node tests/network.mjs --release
npx playwright install webkit
node tests/browser.mjs --webkit --short
node tests/soak.mjs --dual
```

`node tools/preview.mjs` 需要测试构建和可用的 FFmpeg，可用环境变量 `FFMPEG` 指定程序路径。测试构建和截图保存在 `tests/out`。正式版没有 `window.testApp` 调试入口。
