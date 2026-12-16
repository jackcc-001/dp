'use strict'

const {test}=require('node:test')
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const Book=require('../public/book')
const Availability=require('../public/availability')
const source=readFileSync(join(__dirname,'../public/app.js'),'utf8').split("document.addEventListener('click',event=>")[0]
const date='2099-07-01'
function book(overrides={}){
 const raw={id:'test',date,start:720,end:900,people:1,title:'东京陪同',kind:'拍照陪同',price:300,paid:0,
  stops:[{title:'碰面地点待定',text:'集合地点'},{title:'花园'}],extras:[],expenses:[],note:'私人备注',
  deposit:{amount:100,plan:'returned',log:[]},...overrides}
 return Book.read({...Book.blank(),trips:[raw]})
}
function ui(db,extra=''){
 return runInNewContext(source+'\n;({meeting,asText,events,later,conflict,availabilityEntries,startPage,meetingEditor'+extra+'})',{
  db,Book,Availability,account:'test',document:{querySelector:()=>({})}
 })
}

test('地点未定的行程保存定金、顺序与隐私，不向地图或收藏传占位文字',()=>{
 const db=book(),trip=db.trips[0],screen=ui(db)
 assert.equal(Book.totals(trip).pending,100)
 assert.deepEqual(Book.routeProgress(trip),{total:1,visited:0,next:1})
 const card=screen.meeting(trip)
 assert.match(card,/补碰面地点/)
 assert.doesNotMatch(card,/placeMap|copyPlace|savePlace|meetText/)
 const text=screen.asText(trip,'share')
 assert.match(text,/碰面地点稍后再确认。[\s\S]*花园/)
 assert.doesNotMatch(text,/碰面地点待定|私人备注|定金/)
 trip.stops[0].title='新宿站'
 const restored=Book.read(db).trips[0]
 assert.match(screen.meeting(restored),/placeMap:0/)
 assert.match(screen.asText(restored,'share'),/碰面地点 · 新宿站/)
 assert.equal(restored.deposit.amount,100)
})

// 保留真实表单回调和按钮分发，只替代弹窗容器、草稿读取及写盘。
function meetingScreen(db,guest=false){
 const state={saves:[],nodes:{},draft:{},notices:[]}
 const sheet={querySelector:()=>state.draft,close(){state.closed=true}}
 const document={querySelector:key=>key==='#sheet'?sheet:state.nodes[key]??={}}
 return runInNewContext(source+`
  form=(title,html,submit,save,alt)=>Object.assign(state,{title,html,submit,save,alt})
  render=()=>{}
  tell=message=>state.notices.push(message)
  changed=(message,top,...features)=>{
   state.saves.push(features.join(','))
   if(state.fail)storageOk=false
  }
  Object.assign(state,{action,asText,meeting,conflict})
 `,{db,Book,document,state,account:guest?'':'test',storageOk:true,
  FormData:class{constructor(data){return Object.entries(data)}},favoritePicker:()=>'',wireFavoritePicker(){}})
}

test('清空前返回修改保留草稿，确认后只清碰面信息，旧单原账、收藏、档期和路线进度不变',async()=>{
 const db=book({title:'亲子半日游',look:'蓝背包',paid:50,extras:[{minutes:30,money:80}],
  expenses:[{label:'门票',money:40,own:false},{label:'交通',money:10,own:true}],
  stops:[{title:'新宿站',text:'东口'},{title:'花园',done:true},{title:'商场',skip:true},{title:'咖啡馆'}]})
 db.favorites.push({id:'star',title:'新宿站',city:'东京',note:'备用',details:{address:'东口'}})
 const t=db.trips[0]
 Book.settle(t,'returned',35)
 Book.settle(t,'applied',20)
 const before=structuredClone(db),screen=meetingScreen(db)
 await screen.action('meeting',t.id)
 assert.match(screen.alt,/清空碰面信息/)
 screen.draft={place:'临时站',detail:'<出口>',look:''}
 screen.nodes['#clearMeeting'].onclick()
 assert.equal(screen.submit,'确认清空')
 assert.doesNotMatch(screen.html,/name="rename"/)
 screen.nodes['#backMeeting'].onclick()
 assert.match(screen.html,/临时站/)
 assert.match(screen.html,/&lt;出口&gt;/)
 assert.doesNotMatch(screen.html,/蓝背包/)
 assert.deepEqual(db,before)
 assert.deepEqual(screen.saves,[])
 screen.nodes['#clearMeeting'].onclick()
 screen.save({})
 assert.deepEqual(screen.saves,['trip'])
 const expected=structuredClone(before)
 Object.assign(expected.trips[0].stops[0],{title:'碰面地点待定',text:''})
 expected.trips[0].look=''
 assert.deepEqual(Book.read(JSON.parse(JSON.stringify(db))),expected)
 assert.deepEqual(Book.totals(t),Book.totals(before.trips[0]))
 assert.deepEqual(Book.routeProgress(t),{total:2,visited:1,next:3})
 assert.equal(screen.conflict(date,900,930),t)
 assert.match(screen.meeting(t),/补碰面地点/)
 assert.doesNotMatch(screen.asText(t,'share'),/新宿站|东口|蓝背包|商场/)
 await screen.action('meeting',t.id)
 assert.equal(screen.alt,'')
 screen.save({place:'东京站',detail:'南口',look:'红帽子'})
 assert.match(screen.asText(t,'share'),/碰面地点 · 东京站\n南口/)
 assert.deepEqual(Book.totals(t),Book.totals(before.trips[0]))
 assert.equal(t.title,'亲子半日游')
})

test('同名或截短的旧地点可一起改名，明确保留标题时不改，原时薪与未处理定金保留',async()=>{
 for(const place of ['新宿站集合','新宿站','新宿站'+ '日本旅馆'.repeat(7)]){
  for(const rename of [true,false]){
   const name=place.replace(/集合$/,'').slice(0,26)
   const db=book({title:name,stops:[{title:place,text:'东口'}],...Book.pricing('hourly','JPY',3200,180)})
   const t=db.trips[0],before=structuredClone(t),screen=meetingScreen(db)
   await screen.action('meeting',t.id)
   screen.nodes['#clearMeeting'].onclick()
   assert.match(screen.html,/name="rename" checked/)
   screen.save(rename?{rename:'on'}:{})
   assert.equal(t.title,rename?'东京陪同':name)
   assert.deepEqual(Book.totals(t),Book.totals(before))
   assert.equal(t.hourlyRate,3200)
   assert.equal(t.billedMinutes,180)
   assert.match(screen.asText(t,'share'),/碰面地点稍后再确认/)
   if(rename)for(const kind of ['share','quote','statement'])assert.doesNotMatch(screen.asText(t,kind),/新宿站|东口/)
  }
 }
})

test('访客写盘失败、切换到下一单或已结束时，清空和取消入口不能误改原记录',async()=>{
 const db=book({title:'东站',stops:[{title:'东站',text:'出口'}],look:'白上衣'})
 const t=db.trips[0],guest=meetingScreen(db,true)
 const before=structuredClone(db)
 await guest.action('meeting',t.id)
 guest.nodes['#clearMeeting'].onclick()
 guest.fail=true
 guest.save({rename:'on'})
 assert.deepEqual(db,before)
 assert.match(guest.save({rename:'on'}),/未清空/)
 const screen=meetingScreen(db)
 await screen.action('meeting',t.id)
 screen.nodes['#clearMeeting'].onclick()
 db.trips.push({...structuredClone(t),id:'next'})
 db.id='next'
 const both=structuredClone(db)
 assert.match(screen.save({rename:'on'}),/重新打开/)
 for(const key of ['cancelTrip','finishNow','meeting'])await screen.action(key,t.id)
 assert.equal(screen.notices.length,3)
 assert.deepEqual(db,both)
 db.id=t.id
 t.done=true
 assert.match(screen.save({rename:'on'}),/重新打开/)
 assert.deepEqual(t,{...before.trips[0],done:true})
 assert.deepEqual(screen.saves,[])
})

test('访客取消最后一单后仍能处理定金，处理后提示原账在本机，不展示历史账目',()=>{
 const db=book({title:'测试集合点',done:true,cancelled:true,cancelDeposit:{pending:true}})
 const main={}
 const archive=runInNewContext(source+'\narchive',{db,Book,account:'',document:{querySelector:()=>main}})
 archive('bills')
 assert.match(main.innerHTML,/取消后待处理的定金/)
 assert.match(main.innerHTML,/data-do="cancelDeposit:test"/)
 const t=db.trips[0]
 t.cancelDeposit=Book.cancelDecision(t,'retain')
 archive('bills')
 assert.match(main.innerHTML,/取消后的定金已记录/)
 assert.match(main.innerHTML,/历史账单/)
 assert.doesNotMatch(main.innerHTML,/还没有账单|测试集合点|取消前的账目|100 日元|cancelDeposit:test/)
})

test('旧归档不能隐去待处理定金，确认取消后保留退款和费用，行程、账单、推荐与冲突判定一致',()=>{
 const db=book({expenses:[{money:110,own:true,label:'车费'}]})
 const t=db.trips[0]
 assert.throws(()=>Book.read({...db,trips:[{...t,cancelled:true,done:true}]}))
 Book.settle(t,'returned',100)
 assert.throws(()=>Book.read({...db,trips:[{...t,cancelled:true}]}))
 assert.throws(()=>Book.read({...db,trips:[{...t,cancelled:'false'}]}))
 const screen=ui(db,',cancelledView,cancelTrip,submit(){let submit;form=(name,info,label,fn)=>{submit=fn};changed=()=>{};cancelTrip(db.trips[0]);submit()}')
 assert.equal(screen.events(date).length,1)
 assert.equal(screen.conflict(date,720,900).id,t.id)
 screen.submit()
 assert.equal(t.cancelled,true)
 const restored=Book.read(JSON.parse(JSON.stringify(db)))
 const saved=restored.trips[0]
 assert.equal(saved.done,true)
 assert.equal(saved.deposit.returned,100)
 assert.deepEqual(saved.deposit.log,t.deposit.log)
 assert.equal(saved.expenses[0].money,110)
 const card=screen.cancelledView(saved)
 assert.match(card,/已取消/)
 assert.match(card,/退还定金/)
 assert.match(card,/个人花费 · 车费/)
 assert.doesNotMatch(card,/data-do="(edit|resume|settle|quickBill)/)
 assert.equal(Book.state(saved),'cancelled')
 for(const mode of ['all','past','cancelled'])assert.equal(Book.list(restored.trips,{mode}).length,1)
 for(const mode of ['due','paid','upcoming'])assert.equal(Book.list(restored.trips,{mode}).length,0)
 assert.equal(Book.visible(restored.trips,false).length,0)
 assert.equal(screen.startPage(),'trips')
 assert.equal(screen.conflict(date,720,900),undefined)
 assert.equal(screen.later({...saved,id:'first',start:540,end:650}),undefined)
 assert.equal(screen.events(date).length,0)
 assert.equal(screen.availabilityEntries().length,0)
 const slots=[{date,start:600,end:1080}]
 assert.deepEqual(Availability.suggest(restored,[saved],date),slots)
 assert.equal(Availability.check(restored,[saved],slots),'')
})
