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

test('iPhone 优先显示所在浏览器，Safari 与 Chrome 都能在共享菜单中找到主屏幕入口',()=>{
 for(const [agent,browser] of [['Version/26.0 Mobile Safari/604.1','Safari'],['CriOS/145.0 Mobile Safari/604.1','Chrome']]){
  const device=phone({userAgent:'Mozilla/5.0 (iPhone) '+agent})
  device.home.guide()
  const main=device.help().match(/<section>(.*?)<\/section>/s)[1]
  assert.ok(main.includes('iPhone · '+browser))
  assert.match(main,/共享.*查看更多.*添加到主屏幕.*作为网页 App 打开.*「添加」/s)
  if(browser==='Safari')assert.match(main,/「…」.*编辑操作/s)
  else assert.match(main,/地址栏旁.*向上箭头/)
  assert.equal(device.elements.installNow.hidden,true)
 }
})

test('小米等安卓以 Chrome 实际安装菜单为先，同时保留快捷方式及旧版入口',()=>{
 const device=phone({userAgent:'Mozilla/5.0 (Linux; Android 15; Xiaomi) Chrome/147.0 Mobile Safari/537.36'})
 device.home.guide()
 const main=device.help().match(/<section>(.*?)<\/section>/s)[1]
 assert.match(main,/安卓 · Chrome.*「⋮」.*「安装并创建快捷方式」.*「安装」.*「创建快捷方式」.*「添加」/s)
 assert.match(main,/添加到主屏幕.*安装应用/)
 assert.doesNotMatch(main,/Safari|共享/)
 assert.equal(device.elements.installNow.hidden,true)
})
