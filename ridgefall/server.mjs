// Single-purpose local relay. Peers receive the same ordered commands on the same
// fixed simulation ticks. Only the bundled HTML and the relay endpoint are served.
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {networkInterfaces} from 'node:os'
import {execFile} from 'node:child_process'
import {randomInt} from 'node:crypto'
import {WebSocketServer,WebSocket} from 'ws'
import {W,H,normalize} from './src/game/data.js'

const root=dirname(process.argv[1])
// Only pages served by this process offer room creation. Static hosts serve the same single-player file.
const template=readFileSync(join(root,process.argv.includes('--testing')?'tests/out/dev.html':'index.html'),'utf8')
const html=Buffer.from(template.replace('<head>','<head><meta name="ridgefall-relay" content="1">'))
const server=createServer((req,res)=>{
  if(req.method!=='GET'||!['/','/index.html'].includes(req.url)){
    res.writeHead(404,{'Content-Type':'text/plain'});res.end('Not found');return
  }
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':html.length,'Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff'})
  res.end(html)
})
const hub=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false})
const rooms=new Map()
server.on('upgrade',(req,socket,head)=>{
  if(req.url!=='/link'||req.headers.origin!=='http://'+req.headers.host||hub.clients.size>=32){socket.destroy();return}
  hub.handleUpgrade(req,socket,head,ws=>hub.emit('connection',ws,req))
})
const send=(ws,message)=>{
  if(ws.readyState===WebSocket.OPEN){
    if(ws.bufferedAmount>1048576){ws.close();return}
    ws.send(JSON.stringify(message))
  }
}
function closeRoom(room){
  if(!room||room.closed)return
  room.closed=true
  rooms.delete(room.code);clearInterval(room.timer)
  for(const peer of room.peers)peer.close()
}
const fail=(ws,message)=>{send(ws,{type:'error',message});ws.close()}
function sanitize(cmd){
  if(!cmd||!['order','train','rally','cancel','leave','support','grenade','build','doctrine'].includes(cmd.type))return
  const stripped={type:cmd.type,append:cmd.append===true}
  if(Array.isArray(cmd.ids))stripped.ids=cmd.ids.filter(i=>Number.isSafeInteger(i)&&i>0).slice(0,32)
  for(const k of ['kind','action'])if(typeof cmd[k]==='string'&&/^[a-z]{1,16}$/.test(cmd[k]))stripped[k]=cmd[k]
  for(const k of ['index','target'])if(Number.isSafeInteger(cmd[k])&&cmd[k]>=0)stripped[k]=cmd[k]
  for(const k of ['p','end']){
    const p=cmd[k]
    if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<=W&&p.y<=H)stripped[k]={x:p.x,y:p.y}
  }
  return stripped
}
hub.on('connection',ws=>{
  ws.alive=true;ws.birth=Date.now()
  ws.on('pong',()=>ws.alive=true)
  ws.on('error',()=>closeRoom(ws.room))
  ws.on('close',()=>closeRoom(ws.room))
  ws.on('message',(buf,binary)=>{
    if(binary)return
    let msg
    try{msg=JSON.parse(buf.toString())}catch{return}
    if(!msg||typeof msg.type!=='string')return
    if(!ws.room){
      if(msg.type==='create'){
        let code
        do code=String(randomInt(100000,1000000))
        while(rooms.has(code))
        const mode=msg.mode==='coop'?'coop':'duel'
        const config=normalize(msg.config||{})
        if(config.mode==='practice'||config.mode==='watch'||mode==='duel'&&config.mode==='hold')config.mode='front'
        const room=ws.room={peers:[ws],code,mode,config,orders:[],tick:0}
        rooms.set(code,room)
        send(ws,{type:'room',code})
      }else if(msg.type==='join'){
        const room=rooms.get(msg.code)
        if(!room||room.peers.length!==1||room.closed)return fail(ws,'房间不存在或已有两名玩家。')
        ws.room=room;room.peers.push(ws)
        room.peers.forEach((peer,player)=>send(peer,{type:'start',player,config:room.config,mode:room.mode}))
      }
      return
    }
    const room=ws.room
    if(room.closed||room.peers.length!==2)return
    if(msg.type==='ready'&&!room.timer){
      ws.ready=true
      if(room.peers.every(a=>a.ready))room.timer=setInterval(()=>{
        const packet={type:'tick',tick:++room.tick,orders:room.orders}
        room.orders=[]
        for(const p of room.peers)send(p,packet)
      },100)
    }else if(msg.type==='order'&&room.orders.length<24){
      const cmd=sanitize(msg.cmd)
      if(cmd)room.orders.push({cmd,player:room.peers.indexOf(ws)})
    }
  })
})
const heartbeat=setInterval(()=>{
  for(const ws of hub.clients){
    if(!ws.alive||(!ws.room?.timer&&Date.now()-ws.birth>15*60*1000))ws.terminate()
    else {ws.alive=false;ws.ping()}
  }
},18000)
heartbeat.unref()
const lan=process.argv.includes('--lan'),port=Number(process.env.PORT||4177)
server.on('error',e=>{
  console.error(e.code==='EADDRINUSE'?'端口已被占用，请关闭旧的游戏服务后重试。':e.message)
  process.exitCode=1
})
server.listen(port,lan?'0.0.0.0':'127.0.0.1',()=>{
  const n=server.address().port,url='http://127.0.0.1:'+n+'/'
  console.log('越岭行动 · 本机地址 '+url)
  if(lan){
    for(const net of Object.values(networkInterfaces()).flat()){
      if(net.family==='IPv4'&&!net.internal)console.log('局域网地址 http://'+net.address+':'+n+'/')
    }
  }
  console.log('双方在浏览器中进入「双人联机」。关闭窗口或按 Ctrl+C 结束服务。')
  if(process.argv.includes('--open')&&process.platform==='darwin')execFile('/usr/bin/open',[url],()=>{})
})
