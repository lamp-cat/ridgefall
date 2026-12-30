import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
import fs from 'node:fs'
fs.mkdirSync('tests/out',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const touch=process.argv.includes('--touch')
const w=touch?390:1280,h=touch?844:810
const page=await browser.newPage({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch})
page.setDefaultTimeout(10000)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const btn=name=>page.locator('[data-do="'+name+'"]:visible').first()
const click=async name=>touch?btn(name).tap():btn(name).click()
const center=()=>touch?page.touchscreen.tap(w*.5,h*.47):page.mouse.click(w*.5,h*.47)
const shot=async n=>{await page.waitForTimeout(360);await page.screenshot({path:'tests/out/drill-'+(touch?'mobile-':'')+n+'.jpg',quality:91})}
const stage=async n=>{
 await page.locator('#practice').filter({hasText:'0'+n+' / 06'}).waitFor({timeout:23000})
 console.log(n,(await page.locator('#practice b').innerText()))
}
try{
 await page.goto(pathToFileURL('index.html').href)
 await click('quick');await page.locator('#time').waitFor()
 await click('pause');await click('quit')
 const save=await page.evaluate(()=>localStorage.getItem('ridgefall.save.v3'))
 assert.ok(save)
 await click('manual');await click('practice')
 await stage(1);await shot('start')
 await click('speed');await click('speed')
 await click('lesson')
 await stage(2);await click('lesson');await center()
 await stage(3);await click('lesson');await click('tab-build');await click('item-trench')
 await shot('trench')
 await center()
 await stage(4);await click('lesson');await click('item-rocket');await click('closeTab')
 await stage(5);await click('lesson');await click('tab-support');await click('item-scan');await center()
 await stage(6);await click('lesson')
 await shot('radar')
 await page.locator('.report').waitFor({timeout:44000})
 await shot('end')
 assert.equal(await page.locator('.report h2').innerText(),'作战胜利')
 await click('quit')
 assert.ok(await btn('continue').isVisible())
 assert.equal(await page.evaluate(()=>localStorage.getItem('ridgefall.save.v3')),save)
 assert.deepEqual(errors,[])
 console.log('Training completed without modifying the saved game',touch)
}catch(e){console.log(errors);await shot('err');throw e}finally{await browser.close()}
