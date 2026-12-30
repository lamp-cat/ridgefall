#!/bin/zsh
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node > /dev/null; then
  echo "双人联机需要 Node.js 18 或更新版本。单人游戏可直接打开 index.html。"
  read -r "?按回车键退出。"
  exit 1
fi
node relay.cjs --lan --open
