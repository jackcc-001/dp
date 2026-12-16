'use strict'

const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInContext,runInNewContext}=require('node:vm')
const {setImmediate:tick}=require('node:timers/promises')
const Book=require('../public/book')
const Availability=require('../public/availability')

const source=['update-view','updates'].map(name=>readFileSync(join(__dirname,'../public/'+name+'.js'),'utf8')).join('\n')
const current={version:'3.4.3',build:'a'.repeat(20)}
const next={version:'3.4.4',build:'b'.repeat(20)}
function client({target='',page='welcome',live=current}={}){
 const events={},nodes={},urls=[],requests=[]
 const on=(name,fn)=>events[name]=fn
 const get=key=>nodes[key]||null
 for(const key of ['#updateBanner','#updateNote','#updateNow','#versionPanel'])nodes[key]={hidden:true}
 const entries=new Map()
 const sessionStorage={
  getItem:key=>entries.get(key)??null,
  setItem:(key,value)=>entries.set(key,value),
  removeItem:key=>entries.delete(key)
 }
 let timer
 const state={
  URL,AbortSignal,get,escapeText:String,queueMicrotask,
  setTimeout(fn){timer=fn},clearTimeout(){timer=null},
  document:{documentElement:{dataset:current},hidden:false,addEventListener:on},
  window:{scrollY:0,addEventListener:on,sessionStorage},navigator:{onLine:true},
  location:{href:'https://example.org/?source=app'+(target?'&wbBuild='+target:''),replace:url=>urls.push(url)},
  history:{replaceState(a,b,url){state.location.href=url}},
  feedbackDraft:{message:''},account:'',page,day:'2026-12-24',
  filters:{trips:{mode:'all',month:'',query:''},bills:{mode:'due',month:'2026-12',query:'测试名称'}},
  trip:()=>({id:'selected'}),Monthly:{activeMonth:()=>nodes['#monthlySelect']?.value||''},
  sheet:{open:false},sessionChanged:false,saving:false,dirty:false,syncError:'',storageOk:true,
  fetch:async(url,options)=>{
   requests.push({url,options})
   const data=await live
   if(data instanceof Error)throw data
   return {ok:data!==null,json:async()=>data}
  }
 }
 const app=runInNewContext(source+'\nPageUpdates',state)
 app.start()
 return {state,nodes,urls,requests,events,app,
  view:()=>JSON.parse(entries.values().next().value),
  async idle(){const run=timer;timer=null;run?.();await tick()},
  release(value){live=value},
  menu(){
   state.sheet.open=true
   nodes['#checkUpdate']={}
   nodes['#versionResult']={}
   app.attachMenu()
   return nodes['#checkUpdate']
  },
  async resume(){
   state.document.hidden=true
   events.visibilitychange()
   state.document.hidden=false
   events.visibilitychange()
   events.pageshow({persisted:true})
   await tick()
  }
 }
}

test('唤醒旧页面合并重复事件，即使版本号相同也按构建标记更新，不发送手帖或凭据',async()=>{
 const app=client()
 await tick()
 assert.equal(app.urls.length,0)
 app.release({...next,version:current.version})
 await app.resume()
 assert.equal(app.requests.length,2)
 for(const {url,options} of app.requests){
  assert.equal(url,'/version.json')
  assert.equal(options.cache,'no-store')
  assert.equal(options.credentials,'omit')
  assert.equal(options.body,undefined)
 }
 assert.deepEqual(app.urls,['https://example.org/?source=app&wbBuild='+next.build])
 await app.resume()
 assert.equal(app.urls.length,1)
})

test('改版后旧 HTML 仍被缓存时不循环跳转，成功加载时移除更新参数',async()=>{
 for(const target of [current.build,next.build]){
  const app=client({target,live:next})
  await tick()
  assert.equal(app.urls.length,0)
  assert.equal(app.nodes['#updateBanner'].hidden,false)
  assert.equal(app.state.location.href.includes('wbBuild'),target!==current.build)
  assert.ok(app.state.location.href.includes('source=app'))
  if(target!==current.build){
   await app.resume()
   assert.equal(app.urls.length,0)
  }
 }
})

test('新版会话、重新登录、唤醒和保存分别声明能读取取消单和取消后的定金',async()=>{
 const calls=[]
 const state={
  window:{addEventListener(){}},document:{documentElement:{dataset:{server:'1'}},addEventListener(){}},
  AbortSignal,fetch:async(url,options)=>{
   const headers=new Headers(options.headers)
   calls.push([url,headers.get('X-Walkbook-Cancellations'),headers.get('X-Walkbook-Cancel-Deposits')])
   return {ok:true,json:async()=>({})}
  }
 }
 const api=runInNewContext(readFileSync(join(__dirname,'../public/account.js'),'utf8')+'\napi',state)
 for(const path of ['session','revision','login','register','book','activity']){
  await api(path,['session','revision'].includes(path)?undefined:{})
  const flag=path==='activity'?null:'1'
  assert.deepEqual(calls.at(-1),['/api/'+path,flag,flag])
 }
})

test('只在登录后原有活跃和唤醒请求中携带实际加载的版本和构建标记',async()=>{
 const seen=[]
 const state={
  window:{addEventListener(){}},document:{documentElement:{dataset:{server:'1',...current}},addEventListener(){}},
  AbortSignal,fetch:async(url,options)=>{
   seen.push([url,new Headers(options.headers)])
   return {ok:true,json:async()=>({})}
  }
 }
 const actions=runInNewContext(readFileSync(join(__dirname,'../public/account.js'),'utf8')+
  '\n;({api,login(){account="登录测试"}})',state)
 for(const path of ['guest-use','feedback','session','revision'])await actions.api(path)
 actions.login()
 for(const path of ['book','feedback','session'])await actions.api(path)
 for(const [,headers] of seen){
  assert.equal(headers.has('X-Walkbook-Version'),false)
  assert.equal(headers.has('X-Walkbook-Build'),false)
 }
 await actions.api('activity',{feature:'open'})
 await actions.api('revision')
 assert.equal(seen.length,9)
 for(const [,headers] of seen.slice(-2)){
  assert.equal(headers.get('X-Walkbook-Version'),current.version)
  assert.equal(headers.get('X-Walkbook-Build'),current.build)
 }
})

test('已登录手帖同日更新后主动上报新版本，切回前台时即使打开事件已去重也能核对版本',async()=>{
 const requests=[]
 const dataset={server:'1'}
 const session={account:'测试',book:Book.blank(),revision:1}
 const state={
  Book,AbortSignal,window:{addEventListener(){},scrollTo(){}},
  document:{documentElement:{dataset},addEventListener(){},hidden:false},
  today:()=>'2026-12-16',localStorage:{getItem:()=>null},sheet:{close(){},replaceChildren(){}},
  archiveState:()=>({}),startPage:()=>'plan',render(){},feedbackDraft:{},filters:{},page:'',day:'',
  fetch:async(url,options)=>{
   const headers=new Headers(options.headers)
   requests.push([url,options.body&&JSON.parse(options.body).feature,
    headers.get('X-Walkbook-Version'),headers.get('X-Walkbook-Build')])
   return {ok:true,json:async()=>url==='/api/activity'?{ok:true}:session}
  }
 }
 const ui=runInNewContext(readFileSync(join(__dirname,'../public/account.js'),'utf8')+
  '\n;({boot,recordOpen,checkRevision})',state)
 await ui.boot()
 const release={version:'3.6.3',build:'b'.repeat(20)}
 Object.assign(dataset,release)
 await ui.boot()
 ui.recordOpen()
 await ui.checkRevision()
 assert.deepEqual(requests,[
  ['/api/session',undefined,null,null],
  ['/api/activity','open',null,null],
  ['/api/session',undefined,null,null],
  ['/api/activity','open',release.version,release.build],
  ['/api/revision',undefined,release.version,release.build]
 ])
})

test('唤醒档期、账单、详情或已滚动页面时自动更新，只在当前标签保存浏览位置',async()=>{
 for(const page of ['plan','bills','bill','trips','walk','welcome']){
  const app=client({page})
  await tick()
  app.state.window.scrollY=300
  app.state.account='临时账号'
  app.release(next)
  await app.resume()
  assert.deepEqual(app.urls,['https://example.org/?source=app&wbBuild='+next.build])
  const saved=app.view()
  assert.equal(saved.page,page)
  assert.equal(saved.y,300)
  assert.equal(saved.target,next.build)
  if(page==='plan')assert.equal(saved.day,'2026-12-24')
  if(page==='bill'||page==='walk')assert.equal(saved.id,'selected')
  assert.deepEqual(saved.bills,app.state.filters.bills)
  assert.doesNotMatch(JSON.stringify(app.requests),/测试名称|临时账号|selected/)
 }
})

test('浏览月报和小卡时可自动更新，正在编辑和未保存时只提示',async()=>{
 for(const preview of [false,true]){
  const app=client({page:'bills'})
  await tick()
  app.state.account='测试'
  app.state.sheet={open:true,scrollTop:48}
  app.nodes['#monthlySelect']={id:'monthlySelect',value:'2026-10',matches:()=>true}
  if(preview)app.nodes['#monthlyBack']={}
  else app.state.document.activeElement=app.nodes['#monthlySelect']
  app.release(next)
  await app.resume()
  assert.equal(app.urls.length,1)
  assert.equal(app.view().report,'2026-10')
  assert.equal(app.view().card,preview)
  assert.equal(app.view().top,48)
 }
 for(const changed of [
  {sheet:{open:true}},{sheet:{oncancel:()=>{}}},{saving:true},{dirty:true},{syncError:'失败'},
  {storageOk:false},{sessionChanged:true},{feedbackDraft:{message:'没写完'}}
 ]){
  const app=client({page:'plan'})
  await tick()
  Object.assign(app.state,changed)
  app.release(next)
  await app.resume()
  assert.equal(app.urls.length,0)
  assert.equal(app.nodes['#updateBanner'].hidden,false)
 }
})

test('表单关闭或保存确认后再次检查更新，若用户又开始编辑则继续等待',async()=>{
 for(const reason of ['focus','dialog','saving']){
  const app=client({page:'bills'})
  await tick()
  if(reason==='focus')app.state.document.activeElement={matches:()=>true}
  if(reason==='dialog')app.state.sheet.open=true
  if(reason==='saving')app.state.saving=true
  app.release(next)
  await app.resume()
  assert.equal(app.urls.length,0)
  app.state.sheet.open=false
  app.state.document.activeElement=null
  app.state.saving=false
  if(reason==='focus'){app.events.focusout();await tick()}
  if(reason==='dialog')app.events.close()
  if(reason==='saving')app.app.retry()
  app.state.sheet.open=true
  await app.idle()
  assert.equal(app.urls.length,0)
  app.state.sheet.open=false
  app.events.close()
  await app.idle()
  assert.equal(app.urls.length,1)
  assert.equal(app.view().page,'bills')
 }
})

test('等候网络时开始操作、切入后台或出现新弹窗都取消自动跳转',async()=>{
 for(const change of [app=>app.events.pointerdown(),app=>app.events.touchmove(),app=>app.events.wheel(),
  app=>{app.state.sheet.open=true},app=>{app.state.document.hidden=true},app=>{app.state.saving=true}]){
  const {promise,resolve}=Promise.withResolvers()
  const app=client({live:promise})
  change(app)
  resolve(next)
  await tick()
  assert.equal(app.urls.length,0)
 }
})

test('离线、旧站缺少版本文件及异常内容不影响使用，重连后空闲时自动更新',async()=>{
 for(const live of [new Error('offline'),null,'登录页面',{build:'bad',version:'3.4.4'},{build:next.build,version:'<html>'}]){
  const app=client({live})
  await tick()
  assert.equal(app.urls.length,0)
  assert.equal(app.nodes['#updateBanner'].hidden,true)
  app.release(next)
  app.events.online()
  await tick()
  assert.equal(app.urls.length,1)
 }
})

test('同标签存储禁用时保留页面并提示，仍允许用户手动更新',async()=>{
 const app=client({page:'plan'})
 await tick()
 app.state.window.sessionStorage.setItem=()=>{throw Error('quota')}
 app.release(next)
 await app.resume()
 assert.equal(app.urls.length,0)
 assert.match(app.nodes['#updateNote'].textContent,/无法保留浏览位置/)
 await app.nodes['#updateNow'].onclick()
 assert.equal(app.urls.length,1)
})

test('从我的菜单切回时可更新并记住菜单所在页',async()=>{
 const app=client({page:'plan'})
 await tick()
 app.menu()
 app.release(next)
 await app.resume()
 assert.equal(app.urls.length,1)
 assert.equal(app.view().menu,true)
 assert.equal(app.view().page,'plan')
})

test('数据管理能手动检查和更新，二次检查保护同步中的账目及关闭弹窗后的反馈草稿',async()=>{
 const app=client()
 await tick()
 const button=app.menu()
 assert.match(app.nodes['#versionPanel'].innerHTML,/3\.4\.3/)
 await button.onclick()
 assert.match(app.nodes['#versionResult'].textContent,/最新/)
 app.release(new Error('断网'))
 await button.onclick()
 assert.match(app.nodes['#versionResult'].textContent,/重试/)
 app.release(next)
 await button.onclick()
 assert.equal(button.textContent,'立即更新')
 app.state.saving=true
 await button.onclick()
 assert.match(app.nodes['#versionResult'].textContent,/保存/)
 app.state.saving=false
 app.state.feedbackDraft.message='未发草稿'
 await button.onclick()
 assert.match(app.nodes['#versionResult'].textContent,/草稿/)
 assert.equal(app.urls.length,0)
 app.state.feedbackDraft.message=''
 await button.onclick()
 assert.equal(app.urls.length,1)
})

test('前进后退缓存恢复时核对会话，不覆盖表单、反馈或网络请求期间刚保存的修改',async()=>{
 for(const scenario of ['same','fresh','draft','dialog','changed','offline']){
  const {promise,resolve,reject}=Promise.withResolvers()
  const {events,state,requests,control}=accountClient(route=>route==='book'?{revision:2}:promise)
  state.sheet.open=scenario==='dialog'
  state.feedbackDraft.message=scenario==='draft'?'草稿':''
  const book=Book.blank()
  book.profile.name='另一台设备'
  const finished=events.pageshow({persisted:true})
  assert.equal(requests[0].route,'session')
  if(scenario==='changed'){
   control.saveChange('已保存')
   await tick()
  }
  if(scenario==='offline')reject(Error('断网'))
  else resolve({account:'测试',revision:scenario==='same'?1:3,book})
  await finished
  assert.equal(control.db.profile.name,scenario==='fresh'?'另一台设备':'',scenario)
  assert.equal(control.revision,scenario==='fresh'?3:scenario==='changed'?2:1,scenario)
  assert.equal(state.page,'plan')
 }
})

function accountClient(respond){
 const source=readFileSync(join(__dirname,'../public/account.js'),'utf8')
 const events={},notices=[],requests=[],nodes={}
 const get=key=>nodes[key]??={}
 const on=(name,fn)=>{events[name]=fn}
 const state={
  document:{documentElement:{dataset:{server:'1'}},addEventListener:on,hidden:false},
  window:{addEventListener:on},feedbackDraft:{message:''},sheet:{open:false,querySelector:()=>null},
  tell:message=>notices.push(message),Book,get,btn:(key,title)=>title,escapeText:String,
  page:'plan',render:()=>{},startPage:()=>'welcome',
  request:(route,values)=>{requests.push({route,values});return respond(route,values)}
 }
 const control=runInNewContext(source+`
  account='测试';revision=1;db=Book.blank();api=request
  ;({saveChange,flush,get revision(){return revision},get db(){return db},get dirty(){return dirty}})`,state)
 return {control,state,events,notices,requests,nodes}
}

test('账号等待对应的最后一次保存回执，断网或错误回执不误报成功，重试后才提示',async()=>{
 const pending=[]
 const {control,notices,nodes,requests}=accountClient(()=>{
  const job=Promise.withResolvers()
  pending.push(job)
  return job.promise
 })
 control.saveChange('行程已保存')
 assert.deepEqual(notices,['正在保存到账号…'])
 control.saveChange('定金已更新')
 assert.equal(requests.length,1)
 pending[0].resolve({revision:2})
 await tick()
 assert.equal(requests.length,2)
 assert.equal(requests[1].values.revision,2)
 assert.doesNotMatch(notices.join(''),/已保存|已更新/)
 pending[1].reject(Error('断网'))
 await tick()
 assert.ok(control.dirty)
 assert.match(nodes['#syncStatus'].innerHTML,/断网.*重试.*导出/)
 assert.doesNotMatch(notices.join(''),/已保存|已更新/)
 const retry=control.flush()
 pending[2].resolve({})
 await retry
 assert.ok(control.dirty)
 assert.match(nodes['#syncStatus'].innerHTML,/无法确认保存结果/)
 const success=control.flush()
 pending[3].resolve({revision:3})
 await success
 assert.equal(control.revision,3)
 assert.equal(control.dirty,false)
 assert.equal(notices.at(-1),'定金已更新')
 assert.match(nodes['#foot'].innerHTML,/已保存到账号/)
})

test('切回账号先检查版本，有更新才读取手帖，保留档期页面，编辑中先提示不替换',async()=>{
 for(const scenario of ['same','changed','dialog','draft','focus','offline','hidden']){
  const book=Book.blank()
  book.profile.name='新资料'
  const {control,events,requests,state,nodes}=accountClient(route=>{
   if(scenario==='offline')throw Error('断网')
   return {account:'测试',revision:scenario==='same'?1:2,...(route==='session'?{book}:{})}
  })
  if(scenario==='hidden')state.document.hidden=true
  if(scenario==='dialog')state.sheet.open=true
  if(scenario==='draft')state.feedbackDraft.message='未发'
  if(scenario==='focus')state.document.activeElement={matches:()=>true}
  await events.visibilitychange()
  assert.equal(control.db.profile.name,scenario==='changed'?'新资料':'',scenario)
  assert.equal(state.page,'plan')
  assert.deepEqual(requests.map(r=>r.route),scenario==='hidden'?[]:scenario==='changed'?['revision','session']:['revision'])
  if(['dialog','draft','focus'].includes(scenario))assert.match(nodes['#syncStatus'].innerHTML,/其他设备/)
  if(scenario==='dialog'){
   state.sheet.open=false
   events.close({target:state.sheet})
   await tick()
   assert.equal(control.db.profile.name,'新资料')
  }
 }
})

test('唤醒核对期间开始填表、本机刚保存或切回后台时不覆盖本页',async()=>{
 for(const scenario of ['editor','save','hidden']){
  const {promise,resolve}=Promise.withResolvers()
  const {control,events,state}=accountClient(route=>{
   if(route==='revision')return {account:'测试',revision:2}
   if(route==='book')return {revision:2}
   return promise
  })
  const checking=events.visibilitychange()
  await tick()
  control.db.profile.name='本页'
  if(scenario==='editor')state.sheet.open=true
  if(scenario==='save')control.saveChange('已保存')
  if(scenario==='hidden')state.document.hidden=true
  resolve({account:'测试',revision:3,book:Book.blank()})
  await checking
  assert.equal(control.db.profile.name,'本页')
  assert.equal(control.revision,scenario==='save'?2:1)
 }
})

function reservation(id,date){
 return {id,date,title:'散步',kind:'陪同',people:1,start:600,end:1080,price:800,paid:120,
  extras:[],expenses:[{label:'车票',money:35,own:true}],stops:[{title:'车站'}],
  deposit:{amount:80,plan:'returned',returned:80,log:[{at:10,mode:'returned',amount:80}]}}
}

function openReport(state){
 const usage=[]
 Object.assign(state,{
  today:()=>'2025-12-01',filters:{bills:{month:''}},isDemo:()=>false,
  dayLabel:String,unit:String,icon:()=>'',pictureControls:()=>'',Image:class{},
  recordUse:key=>usage.push(key),
  modal(_title,html){
   state.sheet.open=true
   state.sheet.querySelector=key=>key.startsWith('#')&&html.includes('id="'+key.slice(1)+'"')?state.get(key):null
   const back=state.sheet.querySelector('#monthlyBack')
   if(back)back.dataset={month:html.match(/data-month="([^"]+)"/)[1]}
  }
 })
 state.get('#monthlyImage').getContext=()=>({})
 runInContext(readFileSync(join(__dirname,'../public/monthly.js'),'utf8'),state)
 runInContext('Monthly.open()',state)
 state.get('#monthlyPrev').onclick()
 return usage
}

test('桌面切回、回退缓存和重新联网时重算所选月份，旧小卡退回月报，不重复上报或丢失原账',async()=>{
 for(const event of ['visibilitychange','pageshow','online']){
  const trips=[reservation('removed','2025-11-10'),reservation('kept','2025-11-11')]
  const original=Book.read({...Book.blank(),trips})
  const updated=structuredClone(original)
  Object.assign(updated.trips[0],{done:true,cancelled:true})
  const {events,state,control,nodes}=accountClient(route=>({
   account:'测试',revision:2,...(route==='session'?{book:updated}:{})
  }))
  Object.assign(control.db,original)
  const usage=openReport(state)
  assert.match(nodes['#monthlyBody'].innerHTML,/已确认服务费<\/dt><dd>1,600/)
  if(event==='online')nodes['#monthlyCard'].onclick()
  else state.document.activeElement=Object.assign(nodes['#monthlySelect'],{matches:()=>true})
  await events[event]({persisted:true})
  assert.equal(control.revision,2)
  assert.equal(state.sheet.querySelector('#monthlySelect').value,'2025-11')
  assert.match(nodes['#monthlyBody'].innerHTML,/已确认服务费<\/dt><dd>800/)
  assert.match(nodes['#monthlyBody'].innerHTML,/已取消 · 1 单/)
  assert.match(nodes['#monthlyBody'].innerHTML,/invoice:removed/)
  assert.deepEqual(control.db.trips,updated.trips)
  assert.deepEqual(usage,['month_report'])
 }
})

test('月报等待手帖期间改月份跟随最新选择，开始填表、账号切换或存在反馈草稿则保留原页',async()=>{
 for(const action of ['month','form','account','draft']){
  const {promise,resolve}=Promise.withResolvers()
  const {events,state,control,nodes}=accountClient(route=>route==='revision'?{account:'测试',revision:2}:promise)
  const usage=openReport(state)
  const checking=events.visibilitychange()
  await tick()
  if(action==='month')nodes['#monthlyPrev'].onclick()
  if(action==='form')state.modal('编辑','<form></form>')
  if(action==='draft')state.feedbackDraft.message='勿删'
  const book=Book.read({...Book.blank(),trips:[reservation('new','2025-10-01')]})
  resolve({account:action==='account'?'另一人':'测试',revision:2,book})
  await checking
  if(action==='month'){
   assert.equal(nodes['#monthlySelect'].value,'2025-10')
   assert.match(nodes['#monthlyBody'].innerHTML,/已确认服务费<\/dt><dd>800/)
  }else{
   assert.equal(control.revision,1)
   assert.equal(control.db.trips.length,0)
   assert.match(nodes['#syncStatus'].innerHTML,action==='account'?/登录状态/:/其他设备/)
  }
  assert.deepEqual(usage,['month_report'])
 }
})

test('断网时月报提示可能过期，核对版本一致后撤下提示，账目和所选月份不变',async()=>{
 let online=false,note=null
 const {state,events,nodes,control}=accountClient(()=>{
  if(!online)throw Error('离线')
  return {account:'测试',revision:1}
 })
 Object.assign(control.db,Book.read({...Book.blank(),trips:[reservation('old','2025-11-10')]}))
 const usage=openReport(state)
 const body=nodes['#monthlyBody'].innerHTML
 const find=state.sheet.querySelector
 const box={querySelector:()=>note,prepend:child=>{note=child}}
 state.sheet.querySelector=key=>key==='.inside'?box:find(key)
 state.document.createElement=()=>({dataset:{},remove(){note=null}})
 await events.visibilitychange()
 assert.match(note.textContent,/档期和月报可能已变动/)
 assert.equal(nodes['#monthlyBody'].innerHTML,body)
 online=true
 await events.online()
 assert.equal(note,null)
 assert.equal(nodes['#syncStatus'].innerHTML,'')
 assert.equal(nodes['#monthlySelect'].value,'2025-11')
 assert.equal(nodes['#monthlyBody'].innerHTML,body)
 assert.deepEqual(usage,['month_report'])
})

test('访客共享浏览器存储，切回和离线回退时重读取消单、释放空档，不写回旧页内容',async()=>{
 for(const scenario of ['visible','back','form','draft','dirty','broken','missing']){
  const date='2099-10-10',raw='tokyo-techo-2',archive='tokyo-techo-cancelled'
  const trip=reservation('kept',date)
  const storage=new Map([[raw,JSON.stringify({...Book.blank(),trips:[trip]})]])
  const {state,events,control,requests,nodes}=accountClient(()=>{throw Error('离线')})
  state.localStorage={getItem:key=>storage.get(key)??null}
  runInContext("account='';revision=0;db=guestBook()",state)
  const slots=()=>Availability.suggest(control.db,control.db.trips,date)
  assert.deepEqual(slots(),[])
  if(scenario==='form')state.sheet.open=true
  if(scenario==='draft')state.feedbackDraft.message='草稿'
  if(scenario==='dirty')control.saveChange('未保存')
  storage.set(raw,JSON.stringify(Book.blank()))
  storage.set(archive,JSON.stringify([{...trip,done:true,cancelled:true}]))
  if(scenario==='broken')storage.set(archive,'{')
  if(scenario==='missing')storage.clear()
  const before=new Map(storage)
  if(scenario==='back')await events.pageshow({persisted:true})
  else await events.visibilitychange()
  if(!['visible','back'].includes(scenario)){
   assert.equal(control.db.trips[0].paid,120)
   assert.equal(control.db.trips[0].cancelled,undefined)
   assert.match(nodes['#syncStatus'].innerHTML,/本机|另一页/)
   if(scenario==='form'){
    state.sheet.open=false
    events.close({target:state.sheet})
    await tick()
   }
  }
  if(['visible','back','form'].includes(scenario)){
   assert.deepEqual(slots(),[{date,start:600,end:1080}])
   assert.equal(control.db.trips[0].cancelled,true)
   assert.equal(control.db.trips[0].deposit.returned,80)
   assert.equal(control.db.trips[0].expenses[0].money,35)
   assert.equal(control.db.trips[0].paid,120)
   assert.equal(state.page,'plan')
  }
  assert.deepEqual(storage,before)
  assert.deepEqual(requests.map(r=>r.route),scenario==='back'?['session']:[])
 }
})
