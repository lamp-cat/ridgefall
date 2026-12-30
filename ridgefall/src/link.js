import {dialog,esc,$} from './ui/menus.js'
import {icon} from './ui/icons.js'
import {MAPS,MODES} from './game/data.js'

export class Link{
  static menu(app){
    const file=location.protocol==='file:'
    if(file||!document.querySelector('meta[name="ridgefall-relay"]')){
      const download=file?'':'<a class="gold" href="https://github.com/lamp-cat/ridgefall/releases/latest/download/ridgefall.zip" target="_blank" rel="noopener noreferrer">下载试玩包 · 含联机服务 '+icon('arrow',17)+'</a>'
      dialog('双人联机','LOCAL NETWORK',`<div class="network-list">
        <p>${file?'已打开离线文件。':'网页版可直接玩单人模式。'}双人对战或合作需要一台电脑在可信局域网内运行联机服务。</p>
        ${download}
        <p>1. 房主${file?'使用':'下载并解压'}试玩包，安装 Node.js 18 或更新版本。Mac 可运行「双人联机.command」，其他系统在游戏目录执行 <code>node relay.cjs --lan</code>。</p>
        <p>2. 两人用浏览器打开终端显示的同一个局域网地址。房主创建房间，另一人输入六位房间号。</p>
      </div>`,'small')
      return
    }
    dialog('双人联机','LOCAL NETWORK',`<div class="network-list">
      <p>创建房间后，将六位房间号给使用同一游戏地址的队友。对战各自指挥一方，合作模式共享蓝方部队。</p>
      <button class="gold" data-do="setupNet">${icon('plus')} 创建房间</button>
      <div class="join"><input id="room-input" placeholder="六位房间号" aria-label="六位房间号" inputmode="numeric" maxlength="6"><button class="flat" data-do="join">加入房间</button></div></div>`,'small')
    $('room-input').onkeydown=e=>{if(e.code==='Enter')app.click('join')}
  }
  constructor(app){
    this.app=app;this.packets=[];this.lastTick=0;this.lastSent=0;this.stopped=false
  }
  connect(code){
    const app=this.app
    app.dialogName='connecting'
    dialog('连接中','CONNECTING','<p class="confirm-msg">正在连接房间…</p>','small')
    const ws=this.ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/link')
    ws.onopen=()=>this.send(code?{type:'join',code}:{type:'create',mode:app.roommode,config:app.config})
    ws.onmessage=e=>{
      if(this.stopped)return
      const packet=JSON.parse(e.data)
      if(packet.type==='room'){
        this.code=packet.code;app.dialogName='lobby'
        dialog('等待队友','WAITING',`<div class="network-list"><p>${MAPS[app.config.map].name} · ${MODES[app.config.mode].name} · ${app.roommode==='coop'?'协同对抗电脑':'双方对战'}</p><button class="room-code" data-do="copy" aria-label="复制房间号">${esc(this.code)} ${icon('copy')}</button><p>另一名玩家在同一服务器选择「双人联机」，填入房间号后双方自动开始。</p></div>`,'small')
      }else if(packet.type==='start'){
        this.mode=packet.mode;this.player=packet.player
        app.start(packet.config,null,packet.mode==='coop'?0:packet.player)
      }else if(packet.type==='tick')this.packets.push(packet)
      else if(packet.type==='error')this.lost(packet.message)
    }
    ws.onclose=()=>{if(!this.stopped)this.lost('连接已中断或队友离开了房间。')}
  }
  send(message){
    if(this.ws?.readyState===WebSocket.OPEN)this.ws.send(JSON.stringify(message))
  }
  ready(){this.send({type:'ready'})}
  order(cmd){
    // Only transmit primitives and map coordinates, never the selected local object.
    const p=cmd.p?{x:cmd.p.x,y:cmd.p.y}:undefined
    this.send({type:'order',cmd:{...cmd,p}})
  }
  advance(){
    const a=this.app
    for(let j=0;j<20&&this.packets.length&&a.game.s.winner===-1;j++){
      const packet=this.packets.shift()
      if(packet.tick!==a.game.s.tick+1){this.lost('房间同步中断。');return}
      for(const order of packet.orders){
        const message=a.game.issue(this.mode==='coop'?0:order.player,order.cmd)
        if(message&&order.player===this.player)a.toast(message)
      }
      a.step()
      this.lastTick=performance.now()
    }
  }
  async copy(){
    try{await navigator.clipboard.writeText(this.code);this.app.toast('已复制房间号')}
    catch{this.app.toast('房间号为 '+this.code)}
  }
  lost(why){
    const a=this.app
    this.close()
    if(a.game?.s.winner>=0)return
    a.runId++;a.busy=false;$('loading').hidden=true;a.frozen=true;a.dialogName='lost'
    dialog('联机已结束','DISCONNECTED','<p class="confirm-msg">'+esc(why)+'</p>','small','<button class="gold" data-do="back">返回主菜单</button>')
  }
  close(){this.stopped=true;this.ws?.close()}
}
