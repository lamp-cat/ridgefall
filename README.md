# 越岭行动 · RIDGEFALL

[**在线开战**](https://lamp-cat.github.io/ridgefall/)　·　[下载试玩包](https://github.com/lamp-cat/ridgefall/releases/latest/download/ridgefall.zip)　·　[33 秒实机预览](https://github.com/lamp-cat/ridgefall/releases/download/v1.0.0/ridgefall-preview.mp4)　·　[版本发布](https://github.com/lamp-cat/ridgefall/releases/latest)

中文 3D 等距视角即时战略游戏。指挥步兵抢占桥头，让工兵修筑战壕，派装甲部队支援前线。士兵会根据来火方向寻找掩体、拖救队友，弹药耗尽时可以自动返回补给点。

![松河谷地的渡口争夺战](ridgefall/docs/screens/bridge.jpg)

## 开始游戏

- **浏览器单人**　打开[在线版](https://lamp-cat.github.io/ridgefall/)，使用支持 WebGL 2 的浏览器。初次游玩可从「战地手册」进入六步实战演练。
- **离线单人**　解压 [ridgefall.zip](https://github.com/lamp-cat/ridgefall/releases/latest/download/ridgefall.zip)，用浏览器打开 `index.html`。单人游戏无需安装 Node.js。
- **双人局域网**　房主安装 Node.js 18 或更新版本，在解压目录运行 `node relay.cjs --lan`。Mac 也可运行「双人联机.command」。两人打开终端显示的同一个局域网地址，输入六位房间号进行对战或合作。请仅在可信网络上启动服务。

进度保存在当前浏览器中。网页版、离线文件和局域网地址各自保存单人进度。GitHub Pages 提供单人游戏和联机指引。

## 第一场行动

左键选择分队，右键行军，按 F 后点击战场可交战推进。按住右键从目的地拖出朝向，让多支分队沿防线展开。按空格暂停并继续下令。使用 N、B、T 调用增援、工事和支援，按 Y 打开战术地图。

| 战场 | 作战选择 |
| --- | --- |
| 松河谷地、霜港工区、日落盐原 | 前线争夺、基地突袭、坚守防线、战地观摩 |
| 山猫旅、磐石团、沙隼连 | 10 种可招募单位、工事与阵地、无人机、烟幕和炮击 |

[完整操作说明](ridgefall/README.md) · [游戏截图](ridgefall/docs/screens) · [测试记录](ridgefall/docs/verification.md) · [公开资料与实现范围](ridgefall/docs/references.md)

## 开发

游戏源码、资源和测试位于 [ridgefall](ridgefall) 目录。推荐 Node.js 24。

```sh
git clone https://github.com/lamp-cat/ridgefall.git
cd ridgefall/ridgefall
npm ci
npm test
npm run build
npm start
```

浏览器打开 [http://127.0.0.1:4177/](http://127.0.0.1:4177/)。`npm start` 默认只监听本机。可在 [Release](https://github.com/lamp-cat/ridgefall/releases/latest) 中下载含视频、构建产物及测试脚本的开发包。网页版由 `gh-pages` 分支提供。

本项目为独立创作的游戏。第三方软件和字体许可随 `index.html` 与 `relay.cjs` 分发。
