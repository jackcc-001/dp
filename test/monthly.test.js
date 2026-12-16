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

function cancel(t,choice,amount){
 const cancelDeposit=Book.cancelDecision(t,choice,amount)
 return fixture(t.id,{...t,done:true,cancelled:true,cancelDeposit})
}
test('只把明确保留的定金加入净额，原单报价、取消支出和旧抵扣都不增加合计',()=>{
 const order=(id,amount,options={})=>fixture(id,{region:Book.china,date:'2026-12-23',
  deposit:{amount,plan:'returned',log:[]},...options})
 const paid=order('normal',0,{date:'2026-12-06',price:8000,paid:8000,expenses:[{label:'交通',own:true,money:500}]})
 const retained=cancel(order('retained',300,{paid:189,expenses:[{label:'车费',own:true,money:30}],
  ...Book.pricing('hourly','CNY',150,120)}),'retain')
 const partial=cancel(order('partial',100),'partial','40')
 const refunded=cancel(order('refunded',900),'refund')
 const legacy=order('old',300,{paid:150})
 Book.settle(legacy,'applied',200)
 Book.settle(legacy,'returned',100)
 Object.assign(legacy,{done:true,cancelled:true})
 const trips=[paid,retained,partial,refunded,legacy]
 const before=structuredClone(trips)
 const report=Monthly.summarize(trips,'2026-12',now)
 assert.deepEqual(report.currencies,[{code:'CNY',count:1,fee:8000,retained:360,own:500,net:7860,unpriced:0,unsettled:0}])
 assert.deepEqual(report.balances,{CNY:{collect:0,refund:0,pending:0}})
 assert.deepEqual([report.count,report.days,report.minutes,report.timed,report.future],[1,1,0,0,0])
 assert.equal(report.cancelled.length,4)
 assert.equal(report.cancelled.find(t=>t.id==='retained').own,30)
 assert.deepEqual(trips,before)
})

test('仅取消单的月份也分币种汇总，跨月补记仍归原行程月，待协商和全退不计收入',()=>{
 const order=(id,amount,region=Book.china)=>fixture(id,{region,deposit:{amount,plan:'returned',log:[]}})
 const part=order('part',50.3)
 Book.settle(part,'returned',20)
 Book.settle(part,'applied',30)
 const delayed=cancel(part,'later')
 const before=Monthly.summarize([delayed,cancel(order('refund',10),'refund')],'2026-12',now)
 assert.deepEqual(before.currencies,[])
 assert.deepEqual(before.balances,{})
 assert.equal(before.cancelled.find(item=>item.id==='part').pending,0.3)
 const final=cancel(delayed,'partial','0.2')
 final.cancelDeposit.at=Date.parse('2027-01-01T16:00:00Z')
 const rows=[final,cancel(order('second',0.2),'retain'),cancel(order('yen',1700,Book.japan),'partial','200')]
 const report=Monthly.summarize(rows,'2026-12',now)
 assert.deepEqual([report.count,report.days,report.timed,report.minutes,report.unsettled.length],[0,0,0,0,0])
 assert.deepEqual(report.currencies.map(g=>[g.code,g.count,g.fee,g.retained,g.net]),[
  ['CNY',0,0,0.3,0.3],['JPY',0,0,1500,1500]
 ])
 assert.deepEqual(Monthly.summarize(rows,'2027-01',now).currencies,[])
 const unknown=fixture('unpriced',{region:Book.china,...Book.pricing('hourly','CNY',100)})
 const group=Monthly.summarize([...rows,unknown],'2026-12',now).currencies.find(g=>g.code==='CNY')
 assert.deepEqual([group.retained,group.fee,group.net],[0.3,null,null])
})

function phone(account,trips){
 const events=[],text=[],elements={}
 const context={
  Book,account,signInForHistory:kind=>events.push(kind),recordUse:key=>events.push(key),
  db:{trips:trips||[fixture('a',{title:'私人地点',date:'2026-01-01',done:true,price:34567}),
   fixture('b',{date:'2025-12-18',done:true,price:12345})]},
  today:()=>'2026-01-01',filters:{bills:{month:''}},sheet:{},modal(){},
  icon:()=>'',unit:()=>'日元',dayLabel:day=>day,escapeText:String,isDemo:()=>false,
  pictureControls:()=>'',presentPicture:(_canvas,file,feature)=>events.push([file,feature]),
  get:selector=>elements[selector]??={},
  Image:class {set src(_url){this.onerror()}}
 }
 elements['#monthlyImage']={isConnected:true,getContext:()=>({fillRect(){},fillText:s=>text.push(s)})}
 runInNewContext(readFileSync(join(__dirname,'../public/monthly.js'),'utf8'),context)
 runInNewContext('Monthly.open()',context)
 return {events,text,elements}
}
test('只有取消单时显示保留定金、展开待协商的账单入口，无月度小卡，补记后不再提示',()=>{
 const order=id=>fixture(id,{date:'2026-01-10',deposit:{amount:2000,plan:'returned',log:[]}})
 const retained=cancel(order('keep'),'partial','500')
 const pending=cancel(order('later'),'later')
 const html=phone('test',[retained,pending]).elements['#monthlyBody'].innerHTML
 assert.match(html,/取消行程保留定金<\/dt><dd>1,500/)
 assert.match(html,/扣除支出后<\/dt><dd>1,500/)
 assert.match(html,/optional" open>[\s\S]*1 笔定金待协商/)
 assert.match(html,/invoice:later[\s\S]*定金待协商 · 2,000 JPY[\s\S]*invoice:keep/)
 assert.equal(html.match(/invoice:later/g).length,1)
 assert.doesNotMatch(html,/monthlyCard|上月服务费|这个月还没有过往行程/)
 const finished=phone('test',[cancel(pending,'refund')]).elements['#monthlyBody'].innerHTML
 assert.doesNotMatch(finished,/待协商|monthly-book|monthlyCard/)
 assert.match(finished,/invoice:later/)
 const normal=fixture('normal',{date:'2026-01-04',done:true,paid:500})
 const {elements,text}=phone('test',[normal,retained,pending])
 elements['#monthlyCard'].onclick()
 assert.match(text.join(' '),/1 天出行 1 次陪同/)
 assert.doesNotMatch(text.join(' '),/1,500|2,000|定金|东京散步|日元/)
})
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
