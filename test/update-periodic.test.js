'use strict'

const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const {setImmediate:tick}=require('node:timers/promises')

const source=['update-view','updates'].map(name=>readFileSync(join(__dirname,'../public/'+name+'.js'),'utf8')).join('\n')
const current={version:'3.7.0',build:'1'.repeat(20)}
const next={version:'3.7.1',build:'2'.repeat(20)}
const interval=300000

// 模拟手机前台计时和后台冻结。推进时间时允许网络请求仍在等待。
async function desktop({ios=false,target=''}={}){
 const timers=new Map(),events={},requests=[],urls=[],nodes={}
 let time=0,id=0,release=current,view
 const on=(key,fn)=>events[key]=fn
 for(const key of ['#updateBanner','#updateNote','#updateNow'])nodes[key]={}
 const state={
  URL,AbortSignal,queueMicrotask,Date:{now:()=>time},
  setTimeout(fn,ms){timers.set(++id,{at:time+ms,fn});return id},clearTimeout:key=>timers.delete(key),
  navigator:{onLine:true,standalone:ios},document:{hidden:false,addEventListener:on,documentElement:{dataset:current}},
  window:{scrollY:30,addEventListener:on,matchMedia:()=>({matches:!ios}),
   sessionStorage:{setItem:(key,value)=>view=JSON.parse(value)}},
  location:{href:'https://example.org/'+target,replace:url=>urls.push(url)},
  fetch:async(url,options)=>{
   requests.push({url,options})
   const result=await release
   if(result instanceof Error)throw result
   return {ok:true,json:async()=>result}
  },
  account:'测试账号',page:'bills',filters:{trips:{},bills:{mode:'due',month:'2026-10'}},
  get:key=>nodes[key],sheet:{open:true,scrollTop:20},Monthly:{activeMonth:()=>'2026-10'},
  sessionChanged:false,feedbackDraft:{message:''},dirty:false,saving:false,syncError:'',storageOk:true,
  checkingLedger:()=>state.checking
 }
 const app=runInNewContext(source+'\nPageUpdates',state)
 app.start()
 await tick()
 return {state,app,urls,nodes,events,requests,timers,get view(){return view},
  publish(value=next){release=value},
  async advance(ms){
   const end=time+ms
   while(timers.size){
    const [key,{at,fn}]=[...timers].sort((a,b)=>a[1].at-b[1].at)[0]
    if(at>end)break
    time=at
    timers.delete(key)
    fn()
    await tick()
   }
   time=end
  }
 }
}

test('桌面月报持续在前台每五分钟检查公开版本，空闲更新保留月份、筛选和滚动位置',async()=>{
 for(const ios of [true,false]){
  const d=await desktop({ios})
  await d.advance(interval)
  assert.equal(d.requests.length,2)
  d.publish()
  await d.advance(interval-1)
  assert.equal(d.requests.length,2)
  await d.advance(1)
  assert.equal(d.requests.length,3)
  for(const {url,options} of d.requests){
   assert.equal(url,'/version.json')
   assert.equal(options.credentials,'omit')
   assert.equal(options.cache,'no-store')
   assert.equal(options.body,undefined)
  }
  assert.deepEqual(d.urls,['https://example.org/?wbBuild='+next.build])
  assert.equal(d.view.report,'2026-10')
  assert.equal(d.view.bills.mode,'due')
  assert.equal(d.view.top,20)
  assert.equal(d.view.y,30)
  assert.equal(d.timers.size,0)
 }
})

test('后台与断网暂停计时，重连、唤醒合并在途请求，检查失败后自动再试',async()=>{
 const d=await desktop()
 d.state.document.hidden=true
 d.events.visibilitychange()
 d.events.pagehide()
 assert.equal(d.timers.size,0)
 await d.advance(2*interval)
 assert.equal(d.requests.length,1)
 d.state.navigator.onLine=false
 d.events.offline()
 d.state.document.hidden=false
 d.events.visibilitychange()
 await d.advance(interval)
 assert.equal(d.requests.length,1)
 const wait=Promise.withResolvers()
 d.publish(wait.promise)
 d.state.navigator.onLine=true
 d.events.online()
 d.events.pageshow({persisted:true})
 d.events.visibilitychange()
 assert.equal(d.requests.length,2)
 assert.equal(d.timers.size,1)
 wait.resolve(new Error('暂时不可用'))
 await tick()
 d.publish()
 await d.advance(interval)
 assert.equal(d.requests.length,3)
 assert.equal(d.urls.length,1)
})

test('定期检查在操作前后都避免抢刷新，停止操作后重新核对再更新',async()=>{
 for(const during of [false,true]){
  const d=await desktop()
  const wait=Promise.withResolvers()
  d.publish(wait.promise)
  await d.advance(interval-100)
  if(!during)d.events.pointerdown()
  await d.advance(100)
  if(during)d.events.touchmove()
  d.publish()
  wait.resolve(next)
  await tick()
  assert.equal(d.urls.length,0)
  await d.advance(900)
  d.events.wheel()
  await d.advance(1199)
  assert.equal(d.urls.length,0)
  await d.advance(1)
  assert.equal(d.urls.length,1)
 }
})

test('核对月报或备份期间手动、定期更新都暂缓，结束后再安全跳转',async()=>{
 for(const manual of [false,true]){
  const d=await desktop()
  d.state.checking=true
  d.publish()
  await d.advance(interval)
  if(manual){
   d.state.sheet.open=false
   await d.nodes['#updateNow'].onclick()
   assert.match(d.nodes['#updateNote'].textContent,/核对账目/)
  }
  assert.equal(d.urls.length,0)
  d.state.checking=false
  d.app.retry()
  await d.advance(1200)
  assert.equal(d.urls.length,1)
 }
})

test('长期前台保留未保存内容、账号冲突与编辑中的表单，旧首页缓存不触发循环跳转',async()=>{
 for(const flags of [{dirty:true},{saving:true},{syncError:'重试'},{sessionChanged:true},
  {feedbackDraft:{message:'草稿'}},{Monthly:{activeMonth:()=>''}},{account:'',storageOk:false},null]){
  const d=await desktop({target:flags?'':'?wbBuild='+next.build})
  Object.assign(d.state,flags)
  d.publish()
  await d.advance(2*interval)
  assert.equal(d.urls.length,0)
  assert.equal(d.nodes['#updateBanner'].hidden,false)
  assert.equal(d.requests.length,3)
 }
})
