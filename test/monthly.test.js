'use strict'

const {test}=require('node:test')
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const Book=require('../public/book.js')
const Monthly=require('../public/monthly.js')

const now=Date.parse('2026-12-14T15:30:00Z')
function fixture(id,props={}){
 const row={id,date:'2026-12-10',title:'东京散步',start:540,end:780,people:2,kind:'陪同',
  price:500,paid:0,extras:[],expenses:[],stops:[{title:'碰面'}],...props}
 return Book.read({...Book.blank(),trips:[row]}).trips[0]
}
test('月报按行程当地日期区分过去、今天未结束和待出行，排除旧示例并保留原记录',()=>{
 const rows=[fixture('jp',{date:'2026-12-14'}),fixture('cn',{date:'2026-12-14',region:Book.china}),
  fixture('done',{date:'2026-12-15',done:true}),fixture('next',{date:'2026-12-16'}),
  fixture('last',{date:'2026-11-30'}),fixture('sample')]
 const before=structuredClone(rows)
 const month=Monthly.summarize(rows,'2026-12',now)
 assert.equal(month.count,2)
 assert.equal(month.days,2)
 assert.equal(month.today,1)
 assert.equal(month.future,1)
 assert.equal(month.currencies.length,1)
 assert.equal(month.currencies[0].fee,1000)
 assert.equal(month.timed,0)
 assert.equal(month.minutes,0)
 assert.equal(Monthly.summarize(rows,'2026-11',now).count,1)
 assert.equal(Monthly.summarize(rows,'2026-10',now).count,0)
 assert.deepEqual(rows,before)
 assert.equal(Monthly.shift('2027-01',-1),'2026-12')
 assert.equal(Monthly.shift('2026-12',1),'2027-01')
})

test('分币种汇总，只计确认时长和服务费，延长费用只算一次，定金与垫付不增加收入',()=>{
 const cny={...Book.japan,currency:'CNY'}
 const timed=fixture('timed',{region:cny,...Book.pricing('hourly','CNY',100,75),
  expenses:[{money:20,own:false,label:'代客垫付'},{money:0.1,own:true,label:'个人支出'}],
  deposit:{amount:70,plan:'applied',log:[]}})
 Book.settle(timed,'applied',50)
 Book.settle(timed,'returned',20)
 timed.paid=95
 const free=fixture('freehour',{region:cny,...Book.pricing('hourly','CNY',125,0),
   expenses:[{money:0.2,own:true,label:'个人支出'}]})
 const fixed=fixture('fixed',{extras:[{minutes:30,money:100}],
   deposit:{amount:500,plan:'returned',log:[]},paid:600})
 const month=Monthly.summarize([timed,free,fixed],'2026-12',now)
 assert.equal(month.count,3)
 assert.equal(month.days,1)
 assert.equal(month.timed,2)
 assert.equal(month.minutes,75)
 assert.deepEqual(month.currencies,[
  {code:'CNY',count:2,fee:125,own:0.3,net:124.7,unpriced:0,unsettled:0},
  {code:'JPY',count:1,fee:600,own:0,net:600,unpriced:0,unsettled:1}
 ])
 assert.deepEqual(month.unsettled.map(row=>row.status),['deposit'])
})
test('未确认金额和真正零元分开，未确认的费用不推算净额，待处理同一单只算一次',()=>{
 const rows=[fixture('duration',{...Book.pricing('hourly','JPY',1000),paid:1200}),
  fixture('unknown',{...Book.pricing('fixed','JPY',null),expenses:[{money:100,own:true,label:'交通'}],
   deposit:{amount:100,plan:'returned',log:[]}})]
 const group=()=>Monthly.summarize(rows,'2026-12',now).currencies[0]
 assert.deepEqual(group(),{code:'JPY',count:2,fee:null,own:100,net:null,unpriced:2,unsettled:2})
 rows.push(fixture('zero',{price:0}))
 assert.equal(group().fee,0)
 assert.equal(group().net,null)
 rows.push(fixture('overpaid',{price:500,paid:1000}))
 assert.deepEqual(group(),{code:'JPY',count:4,fee:500,own:100,net:null,unpriced:2,unsettled:3})
 const month=Monthly.summarize(rows,'2026-12',now)
 assert.deepEqual(month.unsettled.map(row=>row.status),['duration','deposit','refund'])
})

test('取消单保留个人支出入口，不计出勤、时长或应收。待收待退分币种，定金未清不重复计尾款',()=>{
 const cancelled=fixture('cancelled',{cancelled:true,done:true,expenses:[{label:'车费',own:true,money:210}],
  ...Book.pricing('hourly','JPY',3000,180)})
 const empty=Monthly.summarize([cancelled],'2026-12',now)
 assert.deepEqual([empty.days,empty.count,empty.minutes,empty.unsettled.length,empty.currencies.length],[0,0,0,0,0])
 assert.equal(empty.cancelled[0].own,210)
 const cny={...Book.japan,currency:'CNY'}
 const rows=[cancelled,fixture('due',{paid:150}),fixture('refund',{region:cny,paid:522.25}),
  fixture('unpriced',{...Book.pricing('hourly','JPY',3000),paid:400}),
  fixture('hold',{deposit:{amount:200,plan:'applied',log:[]}})]
 const month=Monthly.summarize(rows,'2026-12',now)
 assert.deepEqual(month.balances,{JPY:{collect:350,refund:0,pending:200},CNY:{collect:0,refund:22.25,pending:0}})
 assert.equal(month.count,4)
 assert.equal(month.unsettled.length,4)
})

function phone(account){
 const events=[],text=[],elements={}
 const context={
  Book,account,signInForHistory:kind=>events.push(kind),recordUse:key=>events.push(key),
  db:{trips:[fixture('a',{title:'私人地点',date:'2026-01-01',done:true,price:34567}),
   fixture('b',{date:'2025-12-18',done:true,price:12345})]},
  today:()=>'2026-01-01',filters:{bills:{month:''}},sheet:{},modal(){},
  icon:()=>'',unit:()=>'日元',dayLabel:day=>day,escapeText:String,isDemo:()=>false,
  pictureControls:()=>'',presentPicture:(_canvas,file,feature)=>events.push([file,feature]),
  get:selector=>elements[selector]??={},
  Image:class {set src(_url){this.onerror()}}
 }
 elements['#monthlyImage']={isConnected:true,getContext:()=>({fillRect(){},fillText:s=>text.push(s)})}
 runInNewContext(readFileSync(join(__dirname,'../public/monthly.js'),'utf8'),context)
 context.showMonthlyReport()
 return {events,text,elements}
}
test('访客先登录，月份切换与返回不重复上报，月度小卡不输出费用和客人资料',()=>{
 const guest=phone('')
 assert.deepEqual(guest.events,['bills'])
 assert.equal(guest.elements['#monthlyBody'],undefined)
 const {events,text,elements}=phone('test')
 assert.match(elements['#monthlyBody'].innerHTML,/上月服务费 12,345/)
 assert.match(elements['#monthlyBody'].innerHTML,/多 22,222/)
 elements['#monthlyPrev'].onclick()
 assert.equal(elements['#monthlySelect'].value,'2025-12')
 assert.equal(elements['#monthlyPrev'].disabled,true)
 elements['#monthlyCard'].onclick()
 assert.match(text.join(' '),/2025 年 12 月/)
 assert.doesNotMatch(text.join(' '),/私人地点|12345|12,345|东京散步|日元/)
 elements['#monthlyBack'].onclick()
 assert.equal(elements['#monthlySelect'].value,'2025-12')
 assert.deepEqual(events,['month_report',['陪同小记-2025-12.png',undefined]])
})
