'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {runInNewContext}=require('node:vm')
const Book=require('../public/book')
const source=file=>fs.readFileSync(path.join(__dirname,'../public',file+'.js'),'utf8')
const organizer=source('organizer')
const example={id:'place1',city:'东京',title:'银座三越',note:'自己用的休息地点'}

test('旧手帖自动补齐设置和空收藏，不改城市、时区和旧账',()=>{
 const old={version:3,region:{...Book.japan,currency:'CNY'},profile:{name:'测试',about:''},trips:[],blocks:[]}
 const upgraded=Book.read(old)
 assert.deepEqual(upgraded.defaults,Book.workDefaults('CNY'))
 assert.deepEqual(upgraded.favorites,[])
 assert.equal(upgraded.region.zone,'Asia/Tokyo')
 assert.deepEqual(upgraded,Book.read(upgraded))
 assert.ok(!('defaults' in old))
})

test('新单保留计费习惯，不能预填实收定金、实际时长或自动换汇',()=>{
 const db=Book.blank({...Book.japan,currency:'CNY'})
 const {workSettings}=runInNewContext(organizer+'\n;({workSettings})',{Book})
 for(const [billing,amount] of [['hourly',100.5],['fixed',null],['fixed',200],['fixed',0]]){
  const data={billing,currency:'CNY',depositPlan:'applied'}
  db.defaults=workSettings(data,Book.pricing(billing,'CNY',amount),db.defaults,180)
  const copy=Book.read(JSON.parse(JSON.stringify(db)))
  assert.deepEqual(copy,db)
  assert.equal(copy.defaults.deposit,180)
  assert.equal(copy.defaults.plan,'applied')
  assert.deepEqual(Book.tripDraft(copy),{
   region:db.region,billing,kind:'陪同',hourlyRate:billing==='hourly'?amount:null,price:billing==='fixed'?amount:null,route:[]
  })
 }
})

test('拒绝不兼容的金额精度、错误工作时段和无效定金设置',()=>{
 const db=Book.blank()
 for(const invalid of [{hourlyRate:0.1},{currency:'CNY'},{billing:'xxx'},{price:10},{deposit:-5},
  {deposit:0.25},{plan:'received'},{start:-20},{end:1440},{buffer:361},{buffer:null},{minMinutes:0},
  {start:960,end:960},{minMinutes:500},{end:960.5}]){
  assert.throws(()=>Book.read({...db,defaults:{...db.defaults,...invalid}}))
 }
})

test('从档期回复进入常用设置优先显示时间，调整后保留原报价和定金，普通入口仍先显示收费',()=>{
 const db=Book.blank({...Book.japan,currency:'CNY'})
 Object.assign(db.defaults,{hourlyRate:120,deposit:200,plan:'applied'})
 let html,submit,closed,returned
 const editor=runInNewContext(organizer+'\n;defaultsEditor',{
  Book,db,form:(name,body,label,save)=>{html=body;submit=save},
  sheet:{querySelector:()=>({}),addEventListener:(event,handler)=>{closed=handler}},
  regionFields:()=>'',pricingFields:()=>'',amountField:()=>'',depositPlan:()=>'',timing:()=>'',field:()=>'',
  wireRegion(){},wirePricing(){},changed(){},min:Number,
  priceFrom:data=>Book.pricing('hourly',data.currency,Number(data.hourlyRate)),regionFrom:()=>db.region
 })
 editor()
 assert.ok(html.indexOf('收费和定金')<html.indexOf('通常可接单的时间'))
 editor(saved=>{returned=saved})
 assert.ok(html.indexOf('通常可接单的时间')<html.indexOf('收费和定金'))
 const old={...db.defaults}
 submit({...db.region,start:'540',end:'1140',minMinutes:'90',buffer:'15',hourlyRate:'120',deposit:'200',depositPlan:'applied'})
 closed()
 assert.equal(returned,true)
 assert.deepEqual(db.defaults,{...old,start:540,end:1140,minMinutes:90,buffer:15})
 const slots=require('../public/availability').suggest(db,[],'2027-01-14',Date.parse('2027-01-10'))
 assert.deepEqual(slots,[{date:'2027-01-14',start:540,end:1140}])
})

test('复用路线按白名单提取地点，清空上一单的碰面点、备选、偏好、费用和进度',()=>{
 const db=Book.blank()
 const previous={...Book.pricing('hourly','CNY',120,240),region:{...Book.japan,currency:'CNY'},kind:'陪同',
  id:'old',date:'2026-01-01',title:'不带入',people:5,look:'上次穿着',wish:'客人偏好',tasks:[{text:'待办'}],
  stops:[{title:'旧酒店'},{title:'公园',done:true,text:'私人说明'},{title:'备选地点',skip:true},{title:'车站'}],
  expenses:[{label:'咖啡',money:12}],paid:30,deposit:{amount:100},done:true}
 const template=Book.tripDraft(db,previous)
 assert.deepEqual(template,{billing:'hourly',kind:'陪同',hourlyRate:120,price:null,region:previous.region,route:['公园','车站']})
 template.region.city='京都'
 assert.equal(previous.region.city,'东京')
 assert.equal(Book.tripDraft(db,{...previous,...Book.pricing('fixed','CNY',300)}).price,null)
 const {placesReused}=runInNewContext(organizer+'\n;({placesReused})',{})
 assert.equal(placesReused(template.route,' 新站点\n 车站 '),true)
 assert.equal(placesReused(template.route,'新站点'),false)
})

test('同城收藏去重，私人备注不写入路线选项，超长地点在保存前拦截',()=>{
 const db=Book.blank()
 db.favorites=[{...example,title:'A & B <店>'}]
 const context={db,Book,escapeText:s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}
 const {favoritePicker,favoriteIssue}=runInNewContext(organizer+'\n;({favoritePicker,favoriteIssue})',context)
 assert.match(favoritePicker(),/A &amp; B &lt;店&gt;/)
 assert.ok(!favoritePicker().includes(example.note))
 const same={...example,id:'place2',title:'Ａ & b <店>'}
 assert.match(favoriteIssue(same),/同名/)
 assert.equal(favoriteIssue({...same,city:'大阪'}),undefined)
 assert.match(favoriteIssue({...example,title:'长'.repeat(61)}),/60/)
 for(const other of [same,example,{...same,title:'超'.repeat(61)},{...same,title:'两\n行'},{...same,id:'"bad'}]){
  assert.throws(()=>Book.read({...db,favorites:[...db.favorites,other]}))
 }
 assert.deepEqual(Book.read(db),db)
})

test('访客收藏和设置须确认导入，已有手帖合并收藏且保留原设置',()=>{
 const local=Book.blank()
 local.favorites=[example]
 local.defaults.hourlyRate=3000
 let ok,notice
 const context={Book,window:{addEventListener(){}},document:{documentElement:{dataset:{}},addEventListener(){}},
  page:'welcome',day:'',today:()=>'',trip:()=>null,startPage:()=>'welcome',changed(){},
  sheet:{querySelector:()=>null},tell:msg=>{notice=msg},confirmAction:(title,message,submit,fn)=>{ok=fn}}
 const actions=runInNewContext(source('account')+`
 account='testing';db=Book.blank()
 ;({importBook,read:()=>db})`,context)
 actions.importBook(JSON.stringify(local))
 assert.equal(actions.read().favorites.length,0)
 ok()
 assert.deepEqual(structuredClone(actions.read()),local)
 const other=Book.blank()
 other.favorites=[{...example,id:'extra'},{...example,id:'added',title:'新站点'}]
 actions.importBook(JSON.stringify(other))
 assert.equal(actions.read().favorites.length,1)
 ok()
 assert.equal(actions.read().favorites.length,2)
 assert.equal(actions.read().defaults.hourlyRate,3000)
 actions.importBook(JSON.stringify(other))
 assert.match(notice,/没有新的/)
})
