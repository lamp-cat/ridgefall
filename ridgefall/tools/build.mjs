import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('../',import.meta.url)))
const read=p=>readFileSync(p,'utf8')
const encode=(mime,path)=>'data:'+mime+';base64,'+readFileSync(path).toString('base64')
const dev=process.argv.includes('--test')
const js=await build({entryPoints:['src/main.js'],write:false,format:'iife',bundle:true,minify:!dev,
  target:['chrome103','safari16','firefox105'],legalComments:'inline',define:{__TEST__:dev?'true':'false'}})
const fonts=[['Logo','assets/title.woff','woff'],['Barlow','node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2','woff2'],['Mono','node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2','woff2']]
const fontCss=fonts.map(([font,f,format])=>'@font-face{font-family:'+font+';font-weight:100 1000;font-display:swap;src:url('+encode('font/'+format,f)+') format("'+format+'")}').join('\n')
const licenses=['three','@fontsource/barlow-condensed','@fontsource/ibm-plex-mono','@fontsource/noto-sans-sc'].map(name=>name+'\n'+read('node_modules/'+name+'/LICENSE')).join('\n\n')
const css=fontCss+read('src/ui/style.css').replace('__ART__',encode('image/png','assets/ridgefall.png'))
const html=read('src/index.html').replace('/* CSS */',()=>css)
  .replace('/* GAME */',()=>js.outputFiles[0].text.replaceAll('</script','<\\/script'))
  .replace('__CREDITS__',()=>licenses.replaceAll('&','&amp;').replaceAll('<','&lt;'))
mkdirSync('tests/out',{recursive:true})
const path=dev?'tests/out/dev.html':'index.html'
writeFileSync(path,html)
console.log(path,(Buffer.byteLength(html)/1048576).toFixed(2)+' MiB')
if(!dev){
  const license=read('node_modules/ws/LICENSE')
  await build({entryPoints:['server.mjs'],format:'cjs',bundle:true,minify:true,platform:'node',target:'node18',
    outfile:'relay.cjs',external:['bufferutil','utf-8-validate'],banner:{js:'/*! '+license+' */'}})
}
