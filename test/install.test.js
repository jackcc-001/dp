'use strict'

const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')

function phone({standalone=false,userAgent='Android'}={}){
 const events={},elements={installBanner:{},installNow:{},installResult:{},copyHome:{}}
 let help=''
 const home=runInNewContext(readFileSync(join(__dirname,'../public/install.js'),'utf8')+'\nHomeScreen',{
  matchMedia:()=>({matches:standalone}),navigator:{userAgent},
  window:{addEventListener:(name,callback)=>{events[name]=callback}},
  document:{getElementById:id=>elements[id],querySelectorAll:()=>[]},
  get:selector=>elements[selector.slice(1)],
  modal:(title,html)=>{help=html},location:{origin:'https://example.org'},account:'',
  escapeText:value=>value,icon:()=>'',btn:()=>'',glyph:()=>'',sheet:{close(){}},tell(){}
 })
 return {home,events,elements,help:()=>help}
}

test('存在原生安装机会时只在点击后调用一次，取消后保留手动引导',async()=>{
 const {home,events,elements}=phone()
 let calls=0
 events.beforeinstallprompt({preventDefault(){},prompt(){calls++},userChoice:Promise.resolve({outcome:'dismissed'})})
 home.guide()
 assert.equal(calls,0)
 assert.equal(elements.installNow.hidden,false)
 await elements.installNow.onclick()
 await elements.installNow.onclick()
 assert.equal(calls,1)
 assert.match(elements.installResult.textContent,/已取消/)
 assert.equal(elements.installNow.hidden,true)
 events.appinstalled()
 assert.equal(home.available(),false)
})

test('内置浏览器提示换浏览器，独立窗口不再显示横幅',()=>{
 const iphone=phone({userAgent:'iPhone MicroMessenger'})
 iphone.home.guide()
 assert.equal(iphone.elements.installNow.hidden,true)
 assert.match(iphone.help(),/在浏览器中打开/)
 assert.match(iphone.help(),/添加到主屏幕/)
 assert.match(iphone.help(),/导出备份/)
 const app=phone({standalone:true})
 app.home.renderBanner()
 assert.equal(app.elements.installBanner.hidden,true)
})
