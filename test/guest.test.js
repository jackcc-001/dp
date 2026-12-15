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
  return runInNewContext(source+`
   account=signedIn?'testing':''
   db=account?Book.blank():guestBook()
   function changed(){save()}
   ;({recordUse,clearOldGuestDay,guestDayKey,guestOptOut,save,localStorageAvailable,
     action:accountAction,ui,events,get book(){return db},get warning(){return guestWarning()},
     get unsaved(){return dirty},reread(){db=guestBook()}})`,{
   Book,crypto,localStorage,AbortSignal,navigator:{},signedIn,initial:Book.blank,ui,events,
   window:{addEventListener:(key,fn)=>events[key]=fn},
   document:{documentElement:{dataset:{server:'1'}},addEventListener(){},createElement:()=>({click(){}})},
   today:(region=Book.japan)=>Book.wall(region,now).toISOString().slice(0,10),
   get:key=>ui.nodes[key]??={},btn:(key,label)=>key+' '+label,escapeText:String,HomeScreen:{available:()=>false},
   sheet:{querySelector:()=>null,close(){}},tell:msg=>{ui.notice=msg},signInForHistory:()=>ui.locked++,
   confirmAction:(title,description,label,ok)=>{ui.prompt=description;ui.ok=ok},
   modal:(title,body)=>{ui.modal=title+body},page:'welcome',day:'',trip:()=>null,startPage:()=>'welcome',demoId:()=>false,
   Blob,URL:{createObjectURL:blob=>ui.downloads.push(blob)},setTimeout(){},
   fetch:async(url,options)=>{
    requests.push({url,body:JSON.parse(options.body)})
    if(!online)throw Error('offline')
    return {ok:true,json:async()=>({ok:true})}
   }
  })
 }
 return {storage,localStorage,requests,page,setOnline:value=>{online=value},midnight:()=>{now+=60000}}
}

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

const oldKey='tokyo-techo-1',newKey='tokyo-techo-2'
function booking(id,date='2099-12-31'){
 return {id,date,title:'陪同',kind:'陪同',start:600,end:840,people:1,region:{...Book.japan,currency:'CNY'},
  ...Book.pricing('hourly','CNY',100,150),paid:80,extras:[],expenses:[],stops:[{title:'车站'}],
  deposit:{amount:100,plan:'applied',applied:80,log:[{at:1,mode:'applied',amount:80}]}}
}
function oldBook(...trips){
 return JSON.stringify({version:3,region:{...Book.japan,currency:'CNY'},profile:{name:'访客',about:''},trips,blocks:[]})
}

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
