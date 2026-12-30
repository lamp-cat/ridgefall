import {build} from 'esbuild'
import {chromium} from 'playwright'
import fs from 'node:fs'
fs.mkdirSync('tests/out',{recursive:true})
const js=(await build({stdin:{contents:`
import {Game} from './src/game/sim.js'
import {Battle} from './src/render/battle.js'
const b=window.b=new Battle(document.querySelector("canvas"),'high')
window.show=(map,x,y,z,steps=0)=>{
 const g=new Game({map,fog:false,mode:'watch'})
 for(let j=0;j<steps;j++)g.step()
 b.load(g,-1)
 b.view.move(x,y)
 b.view.zoom=z;b.view.recalc()
 b.render(1,2)
 console.log(JSON.stringify(b.renderer.info.render))
}
`,resolveDir:process.cwd()},bundle:true,format:'iife',write:false})).outputFiles[0].text
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
const page=await browser.newPage({viewport:{width:1440,height:900}})
page.on('pageerror',console.error)
page.on('console',msg=>console.log(msg.text().slice(0,440)))
await page.setContent('<body style="margin:0;overflow:hidden"><canvas></canvas></body>')
await page.addScriptTag({content:js})
for(const [id,map,x,y,z,steps] of [['base','vale',52,90,1,0],['close','vale',36,90,2.2,0],['mid','vale',114,89,.91,380],['town','frost',125,90,1,450],['desert','dune',77,49,1,770]]){
 await page.evaluate(a=>window.show(...a),[map,x,y,z,steps])
 await page.screenshot({path:'tests/out/'+id+'.jpg',quality:92})
}
console.log(await page.evaluate(async()=>{
 const t=performance.now()
 for(let j=0;j<45;j++){b.render(.1,j*.03);await new Promise(requestAnimationFrame)}
 return 45000/(performance.now()-t)
}))
}finally{await browser.close()}
