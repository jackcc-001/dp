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

test('待处理定金不能归档，确认取消后保留退款和费用，行程、账单、推荐与冲突判定一致',()=>{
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
