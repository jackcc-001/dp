'use strict'

const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const {setImmediate:tick}=require('node:timers/promises')
const Book=require('../public/book')

const source=readFileSync(join(__dirname,'../public/updates.js'),'utf8')
const current={version:'3.4.3',build:'a'.repeat(20)}
const next={version:'3.4.4',build:'b'.repeat(20)}
function client({target='',page='welcome',live=current}={}){
 const events={},nodes={},urls=[],requests=[]
 const on=(name,fn)=>events[name]=fn
 const get=key=>nodes[key]||null
 for(const key of ['#updateBanner','#updateNote','#updateNow','#versionPanel'])nodes[key]={hidden:true}
 let now=100000
 const state={
  URL,AbortSignal,get,escapeText:String,
  document:{documentElement:{dataset:current},hidden:false,addEventListener:on},
  window:{scrollY:0,addEventListener:on},navigator:{onLine:true},
  location:{href:'https://example.org/?source=app'+(target?'&wbBuild='+target:''),replace:url=>urls.push(url)},
  history:{replaceState(a,b,url){state.location.href=url}},
  Date:{now:()=>now},feedbackDraft:{message:''},account:'',page,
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
 return {state,nodes,urls,requests,events,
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
   now+=30000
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

test('编辑弹窗、输入焦点、反馈草稿、未保存和已滚动页面都不会自动刷新',async()=>{
 for(const changed of [
  {sheet:{open:true}},{sheet:{oncancel:()=>{}}},{saving:true},{dirty:true},{syncError:'失败'},
  {storageOk:false},{sessionChanged:true},{feedbackDraft:{message:'没写完'}},{page:'bill'},{page:'plan'}
 ]){
  const app=client()
  await tick()
  Object.assign(app.state,changed)
  app.release(next)
  await app.resume()
  assert.equal(app.urls.length,0)
  assert.equal(app.nodes['#updateBanner'].hidden,false)
 }
 for(const editing of [true,false]){
  const app=client()
  await tick()
  if(editing)app.state.document.activeElement={matches:()=>true}
  else app.state.window.scrollY=300
  app.release(next)
  await app.resume()
  assert.equal(app.urls.length,0)
 }
})

test('等候网络时开始操作、切入后台或出现新弹窗都取消自动跳转',async()=>{
 for(const change of [app=>app.events.pointerdown(),app=>{app.state.sheet.open=true},app=>{app.state.document.hidden=true}]){
  const {promise,resolve}=Promise.withResolvers()
  const app=client({live:promise})
  change(app)
  resolve(next)
  await tick()
  assert.equal(app.urls.length,0)
 }
})

test('离线、旧站缺少版本文件及异常内容不影响使用，重连提示并允许手动更新',async()=>{
 for(const live of [new Error('offline'),null,'登录页面',{build:'bad',version:'3.4.4'},{build:next.build,version:'<html>'}]){
  const app=client({live})
  await tick()
  assert.equal(app.urls.length,0)
  assert.equal(app.nodes['#updateBanner'].hidden,true)
  app.release(next)
  app.events.online()
  await tick()
  assert.equal(app.urls.length,0)
  assert.match(app.nodes['#updateNote'].textContent,/3\.4\.4/)
  await app.nodes['#updateNow'].onclick()
  assert.equal(app.urls.length,1)
 }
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
 const accountCode=readFileSync(join(__dirname,'../public/account.js'),'utf8')
 for(const scenario of ['same','fresh','draft','dialog','changed','offline']){
  const events={},restored=[]
  const {promise,resolve,reject}=Promise.withResolvers()
  const context={
   document:{documentElement:{dataset:{server:'1'}},addEventListener(){}},
   window:{addEventListener:(name,handler)=>{events[name]=handler}},
   sheet:{open:scenario==='dialog'},feedbackDraft:{message:scenario==='draft'?'草稿':''},
   request:()=>promise,restore:data=>restored.push(data.revision)
  }
  const saved=runInNewContext(accountCode+`
   account='member'; revision=1; db={}; api=request; useSession=restore
   ;(()=>{revision++})`,context)
  const finished=events.pageshow({persisted:true})
  if(scenario==='changed')saved()
  if(scenario==='offline')reject(Error('断网'))
  else resolve({account:'member',revision:scenario==='same'?1:3})
  await finished
  assert.deepEqual(restored,scenario==='fresh'?[3]:[],scenario)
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
