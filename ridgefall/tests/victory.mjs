import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {strict as assert} from 'node:assert'
import fs from 'node:fs'
fs.mkdirSync('tests/out',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
const page=await browser.newPage({viewport:{width:1440,height:900}})
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(10000)
const press=code=>page.keyboard.press(code)
const click=id=>page.locator('[data-do="'+id+'"]:visible').first().click()
const choose=(key,value)=>page.locator('[data-field="'+key+'"][data-value="'+value+'"]').click()
const middle=()=>page.mouse.click(720,423)
const snapshot=async name=>{await page.waitForTimeout(235);await page.screenshot({path:'tests/out/win-'+name+'.jpg',quality:95})}
const waitFor=async t=>{
  await page.waitForFunction(seconds=>{
    const el=document.getElementById('time')
    const [min,sec]=el.innerText.split(':').map(Number)
    return min*60+sec>=seconds||document.querySelector('.report')
  },t,{timeout:80000})
}
try{
  await page.goto(pathToFileURL('index.html').href)
  await click('setup');await choose('map','dune');await choose('goal',240);await choose('level',0)
  await click('deploy');await page.locator('#time').waitFor()
  await click('speed');await click('speed')
  await click('point-0');await press('f');await middle()
  const roster=page.locator('.roster-row')
  await roster.nth(1).click()
  for(const j of [2,3,4])await roster.nth(j).click({modifiers:['Shift']})
  assert.equal(await page.locator('.roster-row.selected').count(),4)
  await click('point-1');await press('f');await middle()
  await click('tab-train');await click('rally');await middle()
  await click('tab-train');await click('item-rocket');await click('item-rifle');await click('closeTab')
  await waitFor(19);await press('y');await snapshot('tactical');await press('y')
  await waitFor(25);await click('tab-train');await click('item-rocket');await click('closeTab')
  await waitFor(37);await snapshot('fight')
  await waitFor(54);await click('tab-train');await click('item-rifle');await click('closeTab')
  await waitFor(78);await click('point-2');await click('tab-train');await click('rally');await middle()
  await waitFor(97);await click('tab-train');await click('item-rifle');await click('closeTab')
  await page.locator('.report').waitFor({timeout:132000})
  await snapshot('result')
  console.log(await page.locator('.report').innerText())
  assert.equal(await page.locator('.report h2').textContent(),'作战胜利')
  await click('quit')
  assert.equal(await page.locator('[data-do="continue"]').count(),0)
  assert.deepEqual(errors,[])
  console.log('Victory and return to menu verified')
}catch(err){await snapshot('error');console.log(errors);throw err}finally{await browser.close()}
