'use strict'

const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const Book=require('../public/book')

// 在两个页面间共享浏览器存储，模拟断网、重试和日本午夜。
const source=readFileSync(join(__dirname,'../public/account.js'),'utf8')
function browser(){
 const storage=new Map(),requests=[]
 let now=Date.parse('2026-12-15T14:59:00Z'),online=true
 const localStorage={
  getItem:key=>storage.get(key)??null,
  setItem:(key,value)=>storage.set(key,value),
  removeItem:key=>storage.delete(key)
 }
 function page(signedIn=false){
  const events={},ui={nodes:{},downloads:[],locked:0}
  const sheet={open:false,querySelector:()=>null,close(){this.open=false}}
  const stored={account:'testing',revision:0,complete:true,book:Book.blank()}
  return runInNewContext(source+`
   account=signedIn?'testing':''
   completeBook=signedIn
   db=account?Book.blank():guestBook()
   function changed(){save()}
   ;({recordUse,clearOldGuestDay,guestDayKey,guestOptOut,save,localStorageAvailable,status,
     action:accountAction,ui,events,get book(){return db},get warning(){return guestWarning()},
     get unsaved(){return dirty},reread(){db=guestBook()}})`,{
   Book,crypto,localStorage,AbortSignal,navigator:{},signedIn,initial:Book.blank,ui,events,
   window:{addEventListener:(key,fn)=>events[key]=fn},
   document:{documentElement:{dataset:{server:'1',version:'8.2.1'}},addEventListener(){},createElement:()=>({click(){ui.filename=this.download}})},
   today:(region=Book.japan)=>Book.wall(region,now).toISOString().slice(0,10),
   get:key=>ui.nodes[key]??={},btn:(key,label)=>key+' '+label,escapeText:String,HomeScreen:{available:()=>false},
   sheet,tell:msg=>{ui.notice=msg},signInForHistory:()=>ui.locked++,
   confirmAction:(title,description,label,ok)=>{ui.prompt=description;ui.ok=ok},
   modal:(title,body)=>{sheet.open=true;ui.modal=title+body},page:'welcome',day:'',trip:()=>null,startPage:()=>'welcome',demoId:()=>false,
   Blob,URL:{createObjectURL:blob=>ui.downloads.push(blob)},setTimeout(){},
   fetch:async(url,options)=>{
    const body=options.body&&JSON.parse(options.body)
    requests.push({url,body})
    if(!online)throw Error('offline')
    if(url==='/api/book'){
     stored.book=Book.read(body.book)
     return {ok:true,json:async()=>({revision:++stored.revision})}
    }
    if(url==='/api/session')return {ok:true,json:async()=>structuredClone(stored)}
    return {ok:true,json:async()=>({ok:true})}
   }
  })
 }
 return {storage,localStorage,requests,page,setOnline:value=>{online=value},midnight:()=>{now+=60000}}
}

test('访客和登录账号的页脚均显示本次加载的版本，刷新状态不重复添加或联网',()=>{
 const b=browser()
 for(const signedIn of [false,true]){
  const p=b.page(signedIn)
  p.status()
  p.status()
  const foot=p.ui.nodes['#foot'].innerHTML
  assert.match(foot,/当前版本 V8\.2\.1/)
  assert.equal(foot.split('>V8.2.1<').length,2)
  assert.match(foot,signedIn?/已保存到账号/:/仅保存在此浏览器/)
 }
 assert.equal(b.requests.length,0)
})

test('访客只在使用功能时上报，当天跨页面去重，次日使用新随机标记',async()=>{
 const b=browser(),first=b.page(),second=b.page()
 await first.recordUse('open')
 await first.recordUse('profile')
 first.save()
 assert.equal(b.requests.length,0)
 await first.recordUse('trip')
 await second.recordUse('bill')
 await first.recordUse('share')
 assert.equal(b.requests.length,1)
 const [{url,body}]=b.requests
 assert.equal(url,'/api/guest-use')
 assert.deepEqual(Object.keys(body).sort(),['day','token'])
 assert.equal(body.day,'2026-12-15')
 assert.match(body.token,/^[a-f0-9]{32}$/)
 assert.equal(b.storage.get(first.guestDayKey),body.day)
 b.midnight()
 second.clearOldGuestDay()
 assert.equal(b.storage.has(first.guestDayKey),false)
 await second.recordUse('poster')
 assert.equal(b.requests[1].body.day,'2026-12-16')
 assert.notEqual(b.requests[1].body.token,body.token)
})

test('访客断网时保留同日重试标记，关闭后停止上报，跨日不重发',async()=>{
 const b=browser(),first=b.page()
 b.setOnline(false)
 await first.recordUse('schedule')
 await b.page().recordUse('returncard')
 assert.deepEqual(b.requests[0],b.requests[1])
 b.storage.set(first.guestOptOut,'off')
 b.setOnline(true)
 await first.recordUse('trip')
 b.midnight()
 await b.page().recordUse('poster')
 assert.equal(b.requests.length,2)
 b.storage.delete(first.guestOptOut)
 await first.recordUse('poster')
 assert.equal(b.requests.length,3)
 assert.notEqual(b.requests[2].body.token,b.requests[0].body.token)
})

test('仅查档期、打开编辑或回复不算访客使用，收藏和成功复制只发当日随机标记',async()=>{
 const b=browser(),page=b.page()
 for(const feature of ['trip_start','schedule_view','poster_start','reply_start'])await page.recordUse(feature)
 assert.equal(b.requests.length,0)
 await page.recordUse('favorite')
 await page.recordUse('reply_copy')
 assert.equal(b.requests.length,1)
 b.midnight()
 await page.recordUse('reply_copy')
 assert.equal(b.requests.length,2)
 assert.notEqual(b.requests[0].body.token,b.requests[1].body.token)
 for(const r of b.requests)assert.deepEqual(Object.keys(r.body).sort(),['day','token'])
})

const oldKey='tokyo-techo-1',newKey='tokyo-techo-2',placeKey='tokyo-techo-3'
const profileKey='tokyo-techo-card-profile'
const cancelledKey='tokyo-techo-cancelled'
const duplicateKey='tokyo-techo-cancelled-originals'
const depositsKey='tokyo-techo-cancel-deposits'
const depositOriginalsKey='tokyo-techo-cancel-deposit-originals'
const offer={kind:'拍照陪同 · 城市散步',terms:'提前一天约好地点',showPrice:true,showMinimum:true}
const place={id:'garden',city:'东京',title:'庭园',note:'东门见'}
const placeText={address:'公园路 1 号',category:'景点',tags:['适合拍照','有座位'],pin:true}
const placeDetails={...placeText,photoId:'a'.repeat(32)}
function booking(id,date='2099-12-31'){
 return {id,date,title:'陪同',kind:'陪同',start:600,end:840,people:1,region:{...Book.japan,currency:'CNY'},
  ...Book.pricing('hourly','CNY',100,150),paid:80,extras:[],expenses:[],stops:[{title:'车站'}],
  deposit:{amount:100,plan:'applied',applied:80,log:[{at:1,mode:'applied',amount:80}]}}
}
function oldBook(...trips){
 return JSON.stringify({version:3,region:{...Book.japan,currency:'CNY'},profile:{name:'访客',about:''},trips,blocks:[]})
}

function cancelledTrip(id){
 return {...booking(id),done:true,cancelled:true,
  deposit:{amount:100,plan:'returned',applied:0,returned:100,log:[{at:1,mode:'returned',amount:100}]},
  expenses:[{label:'车票',money:20,own:true}]}
}
function depositCancellation(id,decision={pending:true}){
 return {...booking(id),cancelled:true,done:true,cancelDeposit:decision}
}

test('待协商和部分保留的访客取消单隔离保存，旧页改主记录后仍能确认导入和备份重开',async()=>{
 const b=browser(),guest=b.page()
 const pending=depositCancellation('waiting')
 const settled=depositCancellation('resolved',{returned:5.5,retained:14.5,at:101})
 guest.book.trips.push(booking('active'),pending,settled,cancelledTrip('old'))
 guest.save()
 assert.equal(guest.unsaved,false)
 const raw=JSON.parse(b.storage.get(newKey)),old=JSON.parse(b.storage.get(cancelledKey))
 assert.deepEqual(raw.trips.map(t=>t.id),['active'])
 assert.deepEqual(old,[cancelledTrip('old')])
 assert.deepEqual(JSON.parse(b.storage.get(depositsKey)),[pending,settled])
 raw.trips[0].paid=83
 b.storage.set(newKey,JSON.stringify(raw))
 const fresh=b.page(),before=structuredClone(fresh.book)
 assert.equal(before.trips[0].paid,83)
 assert.deepEqual(before.trips.map(t=>t.id),['active','old','waiting','resolved'])
 assert.equal(Book.totals(before.trips[2]).pending,20)
 assert.equal(Book.totals(before.trips[3]).pending,0)
 assert.deepEqual(before.trips[3].cancelDeposit,settled.cancelDeposit)
 assert.equal(before.trips[3].deposit.applied,80)
 await fresh.action('backup')
 assert.equal(fresh.ui.locked,1)
 const account=b.page(true),storage=new Map(b.storage)
 await account.action('move')
 assert.match(account.ui.prompt,/4 条行程/)
 assert.equal(b.requests.length,0)
 account.ui.ok()
 assert.equal(b.requests[0].body.cancellations,1)
 assert.deepEqual(b.requests[0].body.book,before)
 assert.deepEqual(b.storage,storage)
 await account.action('backup')
 const file=account.ui.downloads[0]
 assert.match(account.ui.filename,/需V3\.7\.0/)
 assert.equal(JSON.parse(await file.text()).version,'3-cancel-deposits')
 const target=browser(),restored=target.page(true)
 restored.ui.nodes['#file']={files:[file]}
 await restored.action('readImport')
 assert.equal(target.requests.length,0)
 restored.ui.ok()
 assert.deepEqual(target.requests[0].body.book,before)
})

test('旧页反复导入同号备份再取消，以含定金的新归档为准，两版原件留存不串键',async()=>{
 const b=browser(),archived=depositCancellation('same',{returned:10,retained:10,at:88})
 const original=booking('same'),old=cancelledTrip('same')
 b.storage.set(depositsKey,JSON.stringify([archived]))
 for(const legacy of [null,old]){
  b.storage.set(newKey,oldBook(booking('active'),original))
  if(legacy)b.storage.set(cancelledKey,JSON.stringify([legacy]))
  const guest=b.page()
  assert.equal(guest.warning,'')
  assert.deepEqual(Array.from(guest.book.trips,t=>t.id),['active','same'])
  assert.equal(guest.book.trips[1].cancelDeposit.retained,10)
  guest.save()
  assert.deepEqual(JSON.parse(b.storage.get(newKey)).trips.map(t=>t.id),['active'])
  assert.deepEqual(JSON.parse(b.storage.get(depositOriginalsKey)),[original])
  assert.equal(b.storage.has(duplicateKey),false)
  assert.equal(b.storage.get(cancelledKey),legacy?JSON.stringify([old]):undefined)
 }
 const account=b.page(true)
 await account.action('account')
 account.ui.nodes['#duplicateBackup'].onclick()
 const copy=JSON.parse(await account.ui.downloads[0].text())
 assert.equal(copy.version,'review-only')
 assert.deepEqual(copy.trips,[original,old])
 await account.action('move')
 assert.equal(b.requests.length,0)
 account.ui.ok()
 assert.deepEqual(b.requests[0].body.book.trips,Book.read(JSON.parse(oldBook(booking('active'),archived))).trips)
})

test('新版归档和同号原件写盘失败时回退，其他页只改定金也不能覆盖或按旧预览导入',async()=>{
 for(const blocked of [depositsKey,depositOriginalsKey,newKey]){
  const b=browser(),first=depositCancellation('one')
  b.storage.set(depositsKey,JSON.stringify([first]))
  b.storage.set(newKey,oldBook(booking('one'),booking('two')))
  const guest=b.page(),before=new Map(b.storage),write=b.localStorage.setItem
  b.localStorage.setItem=(key,value)=>{if(key===blocked)throw Error('quota');write(key,value)}
  guest.book.trips[0]=depositCancellation('two')
  guest.save('trip')
  assert.match(guest.warning,/保存失败/)
  assert.deepEqual(b.storage,before)
  b.localStorage.setItem=write
  guest.save()
  assert.equal(guest.warning,'')
  const stale=b.page(),account=b.page(true)
  await account.action('move')
  const other=b.page(),raw=b.storage.get(newKey)
  other.book.trips[0].cancelDeposit={returned:0,retained:20,at:50}
  other.save()
  assert.equal(other.warning,'')
  assert.equal(b.storage.get(newKey),raw)
  assert.equal(b.page().book.trips[0].cancelDeposit.retained,20)
  const updated=new Map(b.storage)
  assert.match(account.ui.ok(),/已变化/)
  stale.save()
  assert.match(stale.warning,/另一页/)
  assert.deepEqual(b.storage,updated)
  assert.equal(b.requests.length,0)
  b.storage.set(blocked,'{')
  const broken=b.page()
  broken.save()
  assert.match(broken.warning,/无法读取/)
  assert.equal(b.storage.get(blocked),'{')
 }
})

test('访客导出前只读核对同一浏览器的修改，其他页取消后不能再导出旧的出行单',async()=>{
 const b=browser(),first=b.page()
 first.book.trips.push(booking('future'))
 first.save()
 const other=b.page()
 other.book.trips[0].paid=150
 other.save()
 const saved=new Map(b.storage)
 await first.action('backup')
 assert.equal(JSON.parse(await first.ui.downloads[0].text()).trips[0].paid,150)
 assert.deepEqual(b.storage,saved)
 assert.equal(first.book.trips[0].paid,80)
 other.book.trips[0]=depositCancellation('future')
 other.save()
 await first.action('backup')
 assert.equal(first.ui.locked,1)
 assert.equal(first.ui.downloads.length,1)
 assert.equal(b.requests.length,0)
})

test('含取消单的新版备份避免旧页面误读为已结束，新旧文件均可还原原账',async()=>{
 const sender=browser().page(true)
 sender.book.trips.push(booking('normal'))
 sender.save()
 await sender.action('backup')
 assert.equal(JSON.parse(await sender.ui.downloads[0].text()).version,3)
 sender.book.trips.push(cancelledTrip('archived'))
 sender.save()
 await sender.action('backup')
 assert.equal(sender.book.version,3)
 const file=JSON.parse(await sender.ui.downloads[1].text())
 assert.equal(file.version,'3-cancelled')
 for(const version of [file.version,3]){
  const b=browser(),receiver=b.page(true)
  receiver.ui.nodes['#file']={files:[{text:async()=>JSON.stringify({...file,version})}]}
  await receiver.action('readImport')
  assert.equal(b.requests.length,0)
  receiver.ui.ok()
  assert.deepEqual(b.requests[0].body.book,Book.read(sender.book))
  assert.equal(b.requests[0].body.book.version,3)
 }
})

test('访客取消单与旧页隔离，保留收退款，账号核对导入后才上传',async()=>{
 const b=browser(),guest=b.page()
 guest.book.trips.push(booking('removed'),booking('active'))
 guest.book.favorites.push({...place,details:placeDetails})
 guest.save()
 const stale=b.page()
 guest.book.trips[0]=cancelledTrip('removed')
 guest.book.id='active'
 guest.save()
 assert.equal(guest.unsaved,false)
 const current=JSON.parse(b.storage.get(placeKey))
 assert.deepEqual(current.trips.map(t=>t.id),['active'])
 assert.deepEqual(JSON.parse(b.storage.get(cancelledKey)),[cancelledTrip('removed')])
 stale.book.trips[0].paid=90
 stale.save()
 assert.match(stale.warning,/另一页/)
 current.profile.name='旧页面新增'
 current.trips.push(booking('later'))
 b.storage.set(placeKey,JSON.stringify(current))
 const next=b.page()
 assert.equal(next.book.profile.name,'旧页面新增')
 assert.equal(next.book.favorites[0].details.photoId,placeDetails.photoId)
 assert.deepEqual(Array.from(next.book.trips,t=>t.id),['active','later','removed'])
 const last=next.book.trips.at(-1)
 assert.equal(last.cancelled,true)
 assert.equal(last.deposit.returned,100)
 assert.equal(last.expenses[0].money,20)
 assert.equal(Book.visible(next.book.trips,false).length,2)
 const account=b.page(true)
 await account.action('move')
 assert.match(account.ui.prompt,/3 条行程/)
 assert.equal(b.requests.length,0)
 account.ui.ok()
 const request=b.requests[0].body
 assert.equal(request.cancellations,1)
 assert.deepEqual(request.book.trips.at(-1),structuredClone(last))
})

test('访客取消保存失败回退原件，另一页改变归档时禁止覆盖，损坏时不静默清空',()=>{
 for(const blocked of [cancelledKey,newKey]){
  const b=browser(),guest=b.page()
  guest.book.trips.push(booking('one'),booking('two'))
  guest.save()
  guest.book.trips[0]=cancelledTrip('one')
  guest.save()
  const before=new Map(b.storage)
  const write=b.localStorage.setItem
  b.localStorage.setItem=(key,value)=>{if(key===blocked)throw Error('quota');write(key,value)}
  guest.book.trips[1]=cancelledTrip('two')
  guest.save('trip')
  assert.match(guest.warning,/保存失败/)
  assert.deepEqual(b.storage,before)
  assert.equal(b.requests.length,0)
  b.localStorage.setItem=write
  const stale=b.page()
  b.storage.set(cancelledKey,'{')
  stale.save()
  assert.match(stale.warning,/另一页/)
  const broken=b.page()
  broken.save()
  assert.match(broken.warning,/无法读取/)
  assert.equal(b.storage.get(cancelledKey),'{')
 }
})

test('旧页重新导入重复行程时，档期仍以取消单为准，原件保留并可在登录后核对',async()=>{
 const b=browser()
 const duplicate=booking('repeated')
 b.storage.set(newKey,oldBook(booking('active'),duplicate))
 b.storage.set(cancelledKey,JSON.stringify([cancelledTrip('repeated')]))
 const page=b.page()
 assert.deepEqual(Array.from(Book.visible(page.book.trips,false),t=>t.id),['active'])
 assert.equal(page.book.trips.at(-1).cancelled,true)
 page.book.profile.name='修改'
 page.save()
 assert.deepEqual(JSON.parse(b.storage.get(newKey)).trips.map(t=>t.id),['active'])
 assert.deepEqual(JSON.parse(b.storage.get(duplicateKey)),[duplicate])
 assert.equal(b.page().book.profile.name,'修改')
 await page.action('account')
 assert.doesNotMatch(page.ui.modal,/另存旧记录/)
 const account=b.page(true)
 await account.action('account')
 assert.match(account.ui.modal,/1 条与已取消行程同编号/)
 account.ui.nodes['#duplicateBackup'].onclick()
 const copy=JSON.parse(await account.ui.downloads[0].text())
 assert.equal(copy.version,'review-only')
 assert.throws(()=>Book.read(copy))
 assert.equal(copy.trips.length,1)
 assert.equal(copy.trips[0].id,'repeated')
 assert.equal(copy.trips[0].cancelled,undefined)
 assert.equal(copy.trips[0].deposit.applied,80)
 assert.equal(b.requests.length,0)
})

test('旧页反复写回同号账目，各版原件只留在本机供核对，普通导入只带取消单',async()=>{
 const b=browser()
 b.storage.set(cancelledKey,JSON.stringify([cancelledTrip('same')]))
 const first=booking('same'),second={...first,paid:92}
 for(const copy of [first,second,first]){
  b.storage.set(placeKey,oldBook(copy))
  const guest=b.page()
  guest.save()
  assert.equal(guest.unsaved,false)
  assert.deepEqual(JSON.parse(b.storage.get(placeKey)).trips,[])
  assert.equal(b.page().book.trips[0].deposit.returned,100)
 }
 assert.deepEqual(JSON.parse(b.storage.get(duplicateKey)),[first,second])
 const account=b.page(true)
 await account.action('account')
 account.ui.nodes['#duplicateBackup'].onclick()
 assert.deepEqual(JSON.parse(await account.ui.downloads[0].text()).trips,[first,second])
 await account.action('move')
 assert.match(account.ui.prompt,/1 条行程/)
 assert.equal(b.requests.length,0)
 account.ui.ok()
 assert.deepEqual(b.requests[0].body.book.trips,Book.read(JSON.parse(oldBook(cancelledTrip('same')))).trips)
})

test('同号原件另存失败时回滚，其他页只改变原件或原件损坏也不能覆盖',()=>{
 for(const blocked of [duplicateKey,newKey]){
  const b=browser()
  b.storage.set(newKey,oldBook(booking('dup')))
  b.storage.set(cancelledKey,JSON.stringify([cancelledTrip('dup')]))
  const guest=b.page(),before=new Map(b.storage),write=b.localStorage.setItem
  guest.book.profile.offer=offer
  b.localStorage.setItem=(key,value)=>{if(key===blocked)throw Error('quota');write(key,value)}
  guest.save()
  assert.match(guest.warning,/保存失败/)
  assert.deepEqual(b.storage,before)
  b.localStorage.setItem=write
  guest.save()
  assert.equal(guest.unsaved,false)
  assert.deepEqual(JSON.parse(b.storage.get(duplicateKey)),[booking('dup')])
  b.storage.set(duplicateKey,'{')
  const corrupt=new Map(b.storage)
  guest.save()
  assert.match(guest.warning,/另一页/)
  const broken=b.page()
  broken.save()
  assert.match(broken.warning,/无法读取/)
  assert.deepEqual(b.storage,corrupt)
 }
})

test('两份旧访客副本的同号行程不导回空账号，其他新增记录可单独迁移，旧副本不变',async()=>{
 for(const [key,action] of [[newKey,'previousMove'],[oldKey,'legacyMove']]){
  const b=browser(),account=b.page(true)
  b.storage.set(placeKey,oldBook())
  b.storage.set(cancelledKey,JSON.stringify([cancelledTrip('dup')]))
  b.storage.set(key,oldBook(booking('dup')))
  await account.action(action)
  assert.match(account.ui.notice,/没有新的.*已取消行程同编号/)
  assert.equal(account.ui.ok,undefined)
  b.storage.set(key,oldBook(booking('dup'),booking('later')))
  const before=new Map(b.storage)
  await account.action(action)
  assert.match(account.ui.prompt,/1 条行程.*已取消行程同编号.*原件保留/)
  assert.equal(b.requests.length,0)
  account.ui.ok()
  assert.deepEqual(b.requests[0].body.book.trips.map(t=>t.id),['later'])
  assert.deepEqual(b.storage,before)
 }
})

test('导入时同号行程取消状态不同，明确提示并保留现有状态和收支',async()=>{
 for(const [original,incoming] of [[booking,cancelledTrip],[cancelledTrip,booking]]){
  const b=browser(),account=b.page(true)
  account.book.trips.push(original('dup'))
  account.ui.nodes['#file']={files:[new Blob([oldBook(incoming('dup'))])]}
  await account.action('readImport')
  assert.match(account.ui.notice,/涉及取消.*保留当前手帖.*备份/)
  assert.equal(account.ui.ok,undefined)
  account.ui.nodes['#file'].files=[new Blob([oldBook(incoming('dup'),booking('later'))])]
  await account.action('readImport')
  assert.match(account.ui.prompt,/1 条行程.*涉及取消.*保留当前手帖/)
  account.ui.ok()
  assert.deepEqual(b.requests[0].body.book.trips[0],original('dup'))
 }
})

test('访客导入待确认时发生取消，不能再提交预览里的原行程',async()=>{
 for(const action of ['move','previousMove','legacyMove']){
  const b=browser(),account=b.page(true)
  for(const key of [oldKey,newKey,placeKey])b.storage.set(key,oldBook(booking('current')))
  await account.action(action)
  b.storage.set(cancelledKey,JSON.stringify([cancelledTrip('current')]))
  assert.match(account.ui.ok(),/已变化.*重新核对/)
  assert.equal(account.book.trips.length,0)
  assert.equal(b.requests.length,0)
 }
})

test('新访客和没有常用设置的早期手帖默认三小时，旧访客保存重开保留两小时',()=>{
 const b=browser()
 assert.equal(b.page().book.defaults.minMinutes,180)
 b.storage.set(oldKey,oldBook(booking('first')))
 const page=b.page()
 assert.equal(page.book.defaults.minMinutes,180)
 page.book.defaults.minMinutes=120
 page.save()
 const reopened=b.page()
 assert.equal(reopened.book.defaults.minMinutes,120)
 reopened.book.profile.name='新昵称'
 reopened.save()
 assert.equal(b.page().book.defaults.minMinutes,120)
 assert.equal(b.page().book.trips[0].billedMinutes,150)
})

test('访客公开设置独立保存，旧页改昵称或收藏时仍读同一份手帖和照片',async()=>{
 const b=browser(),old=oldBook(booking('first'))
 b.storage.set(oldKey,old)
 const page=b.page()
 page.book.favorites.push({...place,details:placeDetails})
 page.save()
 const before=b.storage.get(placeKey)
 assert.equal(b.storage.has(profileKey),false)
 page.book.profile.offer=offer
 page.save()
 assert.equal(b.storage.get(oldKey),old)
 assert.equal(b.storage.get(placeKey),before)
 assert.deepEqual(JSON.parse(b.storage.get(profileKey)),offer)
 const fromOldPage=JSON.parse(before)
 fromOldPage.profile={name:'旧页改名',about:'在东京读书'}
 fromOldPage.favorites[0].note='南门见'
 b.storage.set(placeKey,JSON.stringify(fromOldPage))
 const latest=b.page()
 assert.deepEqual(structuredClone(latest.book.profile),{...fromOldPage.profile,offer})
 assert.equal(latest.book.favorites[0].note,'南门见')
 assert.equal(latest.book.favorites[0].details.photoId,placeDetails.photoId)
 await latest.action('backup')
 assert.deepEqual(JSON.parse(await latest.ui.downloads[0].text()).profile.offer,offer)
 await latest.action('legacyBackup')
 assert.equal(JSON.parse(await latest.ui.downloads[1].text()).profile.offer,undefined)
 delete latest.book.profile.offer
 latest.save()
 assert.equal(b.storage.has(profileKey),false)
 assert.equal(b.page().book.profile.offer,undefined)
 assert.equal(b.requests.length,0)
})

test('可约卡设置以外的页面改动不会覆盖另一页的新设置，空间不足时原件保留并可重试',async()=>{
 const b=browser(),page=b.page()
 page.book.profile.offer=offer
 page.save()
 const stale=b.page(),raw=b.storage.get(newKey)
 page.book.profile.offer={kind:'日语翻译'}
 page.save()
 assert.equal(b.storage.get(newKey),raw)
 stale.book.profile.name='未保存'
 stale.save()
 assert.match(stale.warning,/另一页/)
 await stale.action('backup')
 assert.deepEqual(JSON.parse(await stale.ui.downloads[0].text()).profile.offer,offer)
 for(const blocked of [profileKey,newKey]){
  const fresh=b.page(),original=new Map(b.storage),write=b.localStorage.setItem
  fresh.book.profile={name:'新昵称',about:'在东京读书',offer}
  b.localStorage.setItem=(key,value)=>{if(key===blocked)throw Error('quota');write(key,value)}
  fresh.save()
  assert.deepEqual(b.storage,original)
  assert.equal(fresh.unsaved,true)
  assert.match(fresh.warning,/保存失败/)
  b.localStorage.setItem=write
  fresh.save()
  assert.equal(fresh.unsaved,false)
  assert.deepEqual(structuredClone(b.page().book.profile),{name:'新昵称',about:'在东京读书',offer})
  b.storage.clear()
  for(const [key,value] of original)b.storage.set(key,value)
 }
 b.storage.set(profileKey,'{')
 const corrupt=b.page(),original=new Map(b.storage)
 corrupt.save()
 assert.match(corrupt.warning,/无法读取/)
 assert.deepEqual(b.storage,original)
})

test('访客导入和 JSON 导入可带上服务和预约要求，已有设置不会覆盖，清空设置也会同步声明',async()=>{
 for(const mode of ['move','readImport']){
  const b=browser(),guest=b.page()
  guest.book.profile.offer=offer
  guest.save()
  await guest.action('account')
  assert.match(guest.ui.modal,/关于我、服务和预约要求/)
  const next={...Book.blank(),profile:{name:'',about:'',offer:{terms:'已有要求'}}}
  const incoming={...guest.book,favorites:[place]}
  const account=b.page(true)
  if(mode==='readImport')account.ui.nodes['#file']={files:[new Blob([JSON.stringify(guest.book)])]}
  await account.action(mode)
  assert.equal(account.book.profile.offer,undefined)
  assert.match(account.ui.prompt,/可约卡资料/)
  assert.equal(b.requests.length,0)
  account.ui.ok()
  assert.deepEqual(structuredClone(account.book.profile.offer),offer)
  assert.equal(b.requests[0].body.cardProfile,1)
  assert.equal(b.requests[0].body.placeDetails,1)
  assert.deepEqual(b.requests[0].body.book.profile.offer,offer)
  const existing=b.page(true)
  existing.book.profile=next.profile
  if(mode==='move')b.storage.set(newKey,JSON.stringify({...incoming,profile:{name:'',about:''}}))
  else existing.ui.nodes['#file']={files:[new Blob([JSON.stringify(incoming)])]}
  await existing.action(mode)
  assert.match(existing.ui.prompt,/保留原有资料/)
  existing.ui.ok()
  assert.deepEqual(structuredClone(existing.book.profile),next.profile)
  assert.equal(existing.book.favorites.length,1)
  const cleared=b.page(true)
  cleared.save()
  assert.equal(b.requests.at(-1).body.cardProfile,1)
  assert.equal(b.requests.at(-1).body.book.profile.offer,undefined)
 }
})

test('旧访客记录只读回退，登录后核对同一份，首次保存分开后旧页不能覆盖新版',async()=>{
 const b=browser(),raw=oldBook(booking('first'))
 b.storage.set(oldKey,raw)
 const guest=b.page(),account=b.page(true)
 assert.equal(guest.localStorageAvailable(),true)
 assert.equal(guest.book.defaults.currency,'CNY')
 assert.equal(Book.totals(guest.book.trips[0]).due,90)
 await guest.action('account')
 assert.doesNotMatch(guest.ui.modal,/旧版访客记录/)
 await account.action('move')
 assert.match(account.ui.prompt,/1 条行程/)
 assert.equal(account.book.trips.length,0)
 assert.equal(b.storage.has(newKey),false)
 guest.book.defaults.hourlyRate=130
 guest.book.favorites.push({id:'place',city:'东京',title:'公园',note:''})
 guest.save()
 assert.equal(b.storage.get(oldKey),raw)
 b.storage.set(oldKey,oldBook(booking('first'),booking('second')))
 const fresh=b.page()
 assert.equal(fresh.book.defaults.hourlyRate,130)
 assert.equal(fresh.book.favorites.length,1)
 assert.equal(fresh.book.trips.length,1)
 await account.action('move')
 assert.match(account.ui.prompt,/1 条行程.*1 个收藏/)
 assert.equal(b.requests.length,0)
})

test('首次保存收藏详情才切换第三份访客手帖，同页修改或删除详情后继续只写新键',()=>{
 for(const start of [null,oldKey,newKey]){
  const b=browser()
  if(start)b.storage.set(start,oldBook(booking('original')))
  const guest=b.page(),before=new Map(b.storage)
  assert.equal(b.storage.has(placeKey),false)
  guest.book.favorites.push({...place,details:placeDetails})
  guest.save()
  assert.equal(b.storage.size,before.size+1)
  assert.deepEqual(JSON.parse(b.storage.get(placeKey)).favorites,[{...place,details:placeDetails}])
  assert.deepEqual(structuredClone(b.page().book.favorites),[{...place,details:placeDetails}])
  if(start)assert.equal(Book.totals(b.page().book.trips[0]).due,90)
  guest.book.favorites[0].note='改为北门见'
  guest.save()
  assert.equal(b.page().book.favorites[0].note,'改为北门见')
  delete guest.book.favorites[0].details
  guest.save()
  assert.deepEqual(structuredClone(b.page().book.favorites),[{...place,note:'改为北门见'}])
  b.storage.delete(placeKey)
  assert.deepEqual(b.storage,before)
 }
})

test('收藏详情首次保存遇到空间不足可以重试，第三份手帖损坏时不会退回或覆盖旧记录',()=>{
 const b=browser(),old=oldBook(booking('first')),write=b.localStorage.setItem
 b.storage.set(newKey,old)
 const guest=b.page()
 guest.book.favorites.push({...place,details:placeDetails})
 b.localStorage.setItem=()=>{throw Error('quota')}
 guest.save('favorite')
 assert.equal(guest.unsaved,true)
 assert.match(guest.warning,/保存失败/)
 assert.deepEqual(b.storage,new Map([[newKey,old]]))
 b.localStorage.setItem=write
 guest.save()
 assert.equal(guest.unsaved,false)
 assert.equal(b.page().book.favorites[0].details.photoId,placeDetails.photoId)
 const broken=JSON.stringify({...guest.book,favorites:[{...place,details:{photoId:'invalid'}}]})
 b.storage.set(placeKey,broken)
 const fresh=b.page()
 assert.match(fresh.warning,/无法读取/)
 assert.equal(fresh.book.trips.length,0)
 fresh.save('favorite')
 assert.deepEqual(b.storage,new Map([[newKey,old],[placeKey,broken]]))
 assert.equal(b.requests.length,0)
})

test('两版旧页各自补记后只能手动核对并导入，原件不改且不覆盖现有收藏详情',async()=>{
 const b=browser()
 b.storage.set(oldKey,oldBook(booking('first')))
 const guest=b.page()
 guest.book.favorites.push({...place})
 guest.save()
 const second=b.storage.get(newKey)
 guest.book.favorites[0].details=placeDetails
 guest.save()
 assert.equal(b.storage.get(newKey),second)
 const oldest=oldBook(booking('first'),booking('old'))
 const previous=JSON.parse(second)
 previous.trips.push(booking('previous'))
 b.storage.set(oldKey,oldest)
 b.storage.set(newKey,JSON.stringify(previous))
 const fresh=b.page()
 await fresh.action('account')
 assert.match(fresh.ui.modal,/上一版访客记录/)
 assert.match(fresh.ui.modal,/旧版访客记录/)
 assert.deepEqual(Array.from(fresh.book.trips,t=>t.id),['first'])
 for(const [action,id] of [['previous','previous'],['legacy','old']]){
  const before=new Map(b.storage)
  await fresh.action(action+'Backup')
  assert.equal(JSON.parse(await fresh.ui.downloads.at(-1).text()).trips.at(-1).id,id)
  await fresh.action(action+'Move')
  assert.match(fresh.ui.prompt,/1 条行程.*0 个收藏/)
  assert.deepEqual(b.storage,before)
  assert.ok(!fresh.book.trips.some(t=>t.id===id))
  fresh.ui.ok()
  assert.equal(b.page().book.trips.at(-1).id,id)
 }
 assert.deepEqual(Array.from(b.page().book.trips,t=>t.id),['first','previous','old'])
 assert.deepEqual(structuredClone(b.page().book.favorites),[{...place,details:placeDetails}])
 assert.equal(b.storage.get(oldKey),oldest)
 assert.equal(b.storage.get(newKey),JSON.stringify(previous))
 assert.equal(b.requests.length,0)
})

test('启用收藏详情前后打开的其他分页不能覆盖新修改，冲突时能导出本页且不统计使用',async()=>{
 const b=browser(),guest=b.page()
 guest.book.favorites.push({...place})
 guest.save()
 const beforeSwitch=b.page()
 guest.book.favorites[0].details=placeDetails
 guest.save()
 const afterSwitch=b.page()
 guest.book.favorites[0].note='北门集合'
 guest.save()
 const before=new Map(b.storage)
 for(const page of [beforeSwitch,afterSwitch]){
  page.book.favorites[0].note='本页改动'
  page.save('favorite')
  assert.equal(page.unsaved,true)
  assert.match(page.warning,/另一页.*导出/)
  await page.action('backup')
  assert.equal(JSON.parse(await page.ui.downloads[0].text()).favorites[0].note,'本页改动')
  assert.deepEqual(b.storage,before)
 }
 assert.equal(b.requests.length,0)
})

test('访客和 JSON 导入先核对，保留文字、标签及原账号照片，只移除导入的照片引用',async()=>{
 for(const [action,signedIn] of [['move',true],['readImport',true],['readImport',false]]){
  const b=browser(),source=Book.blank()
  const photoOnly={...place,id:'station',title:'车站'}
  source.favorites=[{...place,details:placeDetails},{...photoOnly,details:{photoId:'b'.repeat(32)}}]
  const raw=JSON.stringify(source)
  const existing={...place,id:'local',title:'咖啡馆',details:{photoId:'c'.repeat(32)}}
  if(action==='move')b.storage.set(placeKey,raw)
  const page=b.page(signedIn)
  if(action==='readImport'){
   page.ui.nodes['#file']={files:[new Blob([raw])]}
   page.book.favorites.push(existing)
  }
  const before=structuredClone(page.book),storage=new Map(b.storage)
  await page.action(action)
  assert.match(page.ui.prompt,/2 个收藏.*照片.*不随导入/)
  assert.deepEqual(page.book,before)
  assert.deepEqual(b.storage,storage)
  assert.equal(b.requests.length,0)
  page.ui.ok()
  const expected=[...before.favorites,{...place,details:placeText},photoOnly]
  assert.deepEqual(structuredClone(page.book.favorites),expected)
  if(signedIn){
   assert.deepEqual(b.storage,storage)
   assert.deepEqual(b.requests.map(r=>r.url),['/api/book'])
   assert.equal(b.requests[0].body.placeDetails,1)
   assert.deepEqual(b.requests[0].body.book.favorites,expected)
   assert.doesNotMatch(JSON.stringify(b.requests),/a{32}|b{32}/)
  }else{
   assert.deepEqual(structuredClone(b.page().book.favorites),expected)
   assert.equal(b.requests.length,0)
  }
 }
})

test('新旧两份并存才显示折叠入口，核对旧页新增记录后保留同编号现有账目和设置',async()=>{
 const b=browser(),guest=b.page()
 guest.book.trips.push(booking('first'))
 guest.book.trips[0].paid=100
 guest.book.defaults.hourlyRate=3800
 guest.save()
 await guest.action('account')
 assert.doesNotMatch(guest.ui.modal,/旧版访客记录/)
 const raw=oldBook(booking('first'),booking('second'))
 b.storage.set(oldKey,raw)
 await guest.action('account')
 assert.match(guest.ui.modal,/<details class="optional"><summary>旧版访客记录/)
 await guest.action('legacyBackup')
 assert.equal(Book.read(JSON.parse(await guest.ui.downloads[0].text())).trips[0].paid,80)
 await guest.action('legacyMove')
 assert.match(guest.ui.prompt,/1 条行程.*跳过 1 条/)
 assert.equal(b.page().book.trips.length,1)
 guest.ui.ok()
 const copy=b.page().book
 assert.deepEqual(Array.from(copy.trips,t=>t.id),['first','second'])
 assert.equal(copy.trips[0].paid,100)
 assert.equal(copy.defaults.hourlyRate,3800)
 assert.equal(b.storage.get(oldKey),raw)
 await guest.action('legacyMove')
 assert.match(guest.ui.notice,/没有新的/)
 assert.equal(b.requests.length,0)
})

test('旧页抢先修改或新版其他标签先保存时，不覆盖、不计数、保留本页备份和离开提醒',async()=>{
 for(const key of [oldKey,newKey]){
  const b=browser()
  b.storage.set(oldKey,oldBook(booking('initial')))
  const stale=b.page()
  if(key===oldKey)b.storage.set(oldKey,oldBook(booking('latest')))
  else{
   const newer=b.page()
   newer.book.defaults.hourlyRate=180
   newer.save()
   newer.book.defaults.hourlyRate=200
   newer.save()
   assert.equal(b.page().book.defaults.hourlyRate,200)
  }
  const before=new Map(b.storage)
  stale.book.profile.name='未保存的介绍'
  stale.save('trip')
  assert.match(stale.ui.nodes['#syncStatus'].innerHTML,/另一页.*导出/)
  assert.equal(stale.unsaved,true)
  let warned=false
  stale.events.beforeunload({preventDefault(){warned=true}})
  assert.equal(warned,true)
  await stale.action('login')
  assert.match(stale.ui.modal,/导出本页备份/)
  await stale.action('backup')
  assert.equal(JSON.parse(await stale.ui.downloads[0].text()).profile.name,'未保存的介绍')
  assert.deepEqual(b.storage,before)
  assert.equal(b.requests.length,0)
 }
})

test('访客不能合并或导出旧版历史，冲突备份经确认只保留可见记录，登录后可核对完整旧版',async()=>{
 const b=browser(),past=booking('past','2010-01-01'),finished={...booking('done'),done:true}
 const raw=oldBook(past,finished,booking('future'))
 b.storage.set(oldKey,raw)
 b.storage.set(newKey,raw)
 const guest=b.page()
 for(const key of ['legacyBackup','legacyMove','backup'])await guest.action(key)
 assert.equal(guest.ui.locked,3)
 assert.equal(guest.ui.downloads.length,0)
 b.storage.set(newKey,oldBook(past))
 guest.book.trips[2].paid=110
 guest.save('bill')
 await guest.action('backup')
 assert.match(guest.ui.prompt,/不含.*历史/)
 assert.equal(guest.ui.downloads.length,0)
 guest.ui.ok()
 const copy=Book.read(JSON.parse(await guest.ui.downloads[0].text()))
 assert.deepEqual(copy.trips.map(t=>t.id),['future'])
 assert.equal(copy.id,'future')
 assert.equal(copy.trips[0].paid,110)
 const account=b.page(true)
 await account.action('legacyMove')
 assert.match(account.ui.prompt,/3 条行程/)
 assert.equal(account.book.trips.length,0)
 await account.action('legacyBackup')
 assert.equal(JSON.parse(await account.ui.downloads[0].text()).trips.length,3)
 assert.equal(b.requests.length,0)
})

test('损坏的新键不回退或被覆盖，存储写入失败不计数，恢复后仍能保存',async()=>{
 const b=browser()
 b.storage.set(oldKey,oldBook(booking('previous')))
 b.storage.set(newKey,'{')
 const guest=b.page()
 assert.equal(guest.book.trips.length,0)
 guest.save('trip')
 assert.match(guest.warning,/无法读取/)
 assert.equal(b.storage.get(newKey),'{')
 b.storage.delete(newKey)
 guest.reread()
 assert.equal(guest.book.trips[0].id,'previous')
 const write=b.localStorage.setItem
 b.localStorage.setItem=()=>{throw Error('quota')}
 guest.book.profile.name='待保存'
 guest.save('favorite')
 assert.match(guest.warning,/保存失败/)
 assert.equal(b.storage.has(newKey),false)
 assert.equal(b.requests.length,0)
 b.localStorage.setItem=write
 guest.save()
 assert.equal(guest.unsaved,false)
 assert.equal(guest.warning,'')
 assert.equal(b.page().book.profile.name,'待保存')
})
