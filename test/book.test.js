
'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const Book=require('../public/book.js')

function fixture(){
 const trip={id:'demo',date:'2026-12-15',title:'测试行程',start:540,end:720,people:2,kind:'城市散步',price:500.25,paid:0,extras:[],expenses:[],stops:[{title:'公园'}],deposit:{amount:100,plan:'applied',log:[]}}
 return Book.read({...Book.blank(Book.china),trips:[trip]})
}
test('分次抵扣、退还、撤销、拒绝重复处理',()=>{
 const book=fixture(),t=book.trips[0]
 assert.equal(Book.totals(t).due,500.25)
 Book.settle(t,'applied',60)
 Book.settle(t,'returned',40)
 assert.deepEqual(Book.totals(t),{fee:500.25,credit:0,pending:0,advanced:0,due:440.25})
 assert.throws(()=>Book.settle(t,'returned',40))
 assert.deepEqual(Book.read(book),book)
 Book.undo(t)
 assert.equal(Book.totals(t).pending,40)
 Book.undo(t)
 Book.settle(t,'returned',100)
 assert.equal(Book.totals(t).due,500.25)
})
test('只抵服务费，不抵客人垫付，个人支出不向客人收费',()=>{
 const t=fixture().trips[0]
 t.expenses.push({own:false,label:'垫付',money:30},{own:true,label:'个人花费',money:20})
 t.paid=499.95
 assert.equal(Book.totals(t).credit,0.3)
 assert.throws(()=>Book.settle(t,'applied',0.31))
 Book.settle(t,'applied',0.1)
 Book.settle(t,'applied',0.2)
 assert.equal(Book.totals(t).due,30)
 assert.equal(Book.totals(t).pending,99.7)
 Book.settle(t,'returned',99.7)
 assert.equal(Book.totals(t).pending,0)
})
test('旧版日元已收款保持原值，日元不允许小数',()=>{
 const {trips,blocks,profile}=fixture()
 delete trips[0].deposit
 delete trips[0].region
 Object.assign(trips[0],{price:20000,paid:10000})
 const old=Book.read({trips,blocks,profile}).trips[0]
 assert.equal(old.region.currency,'JPY')
 assert.equal(old.region.zone,'Asia/Tokyo')
 assert.equal(Book.totals(old).due,10000)
 assert.equal(Book.totals(old).pending,0)
 trips[0].price=0.1
 assert.throws(()=>Book.read({trips,blocks,profile}))
})
test('拒绝定金超额、重复编号和无效备份',()=>{
 const book=fixture(),t=book.trips[0]
 assert.throws(()=>Book.settle(t,'applied',101))
 assert.throws(()=>Book.settle(t,'returned',-1))
 t.deposit.applied=1
 assert.throws(()=>Book.read(book))
 t.deposit.applied=0
 book.trips.push(t)
 assert.throws(()=>Book.read(book))
 book.trips.pop()
 t.id='错误编号"'
 assert.throws(()=>Book.read(book))
})
test('当地时间换算和跨日档期',()=>{
 const time='2026-12-15'
 const newYork=Book.places.find(r=>r.city==='纽约')
 assert.equal(Book.instant(time,600,Book.china),Book.instant(time,660,Book.japan))
 assert.equal(Book.instant(time,600,Book.china),Book.instant('2026-12-14',1260,newYork))
 assert.equal(Book.instant(time,600,Book.china)-Book.instant(time,600,Book.japan),3600000)
 assert.ok(Number.isNaN(Book.instant('2026-03-08',150,newYork)))
})


test('首次使用没有示例，服务费留空与确认免费分开',()=>{
 const empty=Book.blank()
 assert.equal(empty.trips.length+empty.blocks.length,0)
 const book=fixture()
 const trip=book.trips[0]
 Object.assign(trip,{pricePending:true,price:0})
 assert.equal(Book.read(book).trips[0].pricePending,true)
 assert.equal(Book.totals(trip).credit,0)
 trip.pricePending=false
 assert.equal(Book.read(book).trips[0].pricePending,false)
 trip.price=300
 assert.equal(Book.totals(trip).credit,100)
})

test('东京作为新账号默认，旧币种保持不变',()=>{
 const fresh=Book.blank()
 assert.deepEqual(fresh.region,{city:'东京',zone:'Asia/Tokyo',currency:'JPY',lang:'ja',map:'google'})
 assert.deepEqual(Book.read(fresh),fresh)
 assert.equal(Book.read(fixture()).trips[0].region.currency,'CNY')
})
test('历史按行程时区判断，支持名称、城市、地点、月份检索，不改变结束或账单状态',()=>{
 const base=fixture().trips[0]
 const now=Date.parse('2026-12-14T15:30:00Z')
 const jp={...base,id:'tokyo',price:10000,title:'银座陪同',region:Book.japan,date:'2026-12-14',stops:[{title:'新宿駅'}]}
 const cn={...base,id:'shanghai',date:'2026-12-14'}
 const old={...cn,id:'old',date:'2026-10-02',done:true}
 const done={...jp,id:'done',date:'2026-12-15',done:true}
 const rows=[cn,old,jp,done,{...base,id:'sample'}]
 const ids=filter=>Book.list(rows,filter,now).map(t=>t.id)
 assert.deepEqual(ids({mode:'past'}),['done','tokyo','old'])
 assert.deepEqual(ids({mode:'upcoming'}),['shanghai'])
 assert.deepEqual(ids({mode:'past',month:'2026-10'}),['old'])
 assert.deepEqual(ids({mode:'past',query:'新宿'}),['done','tokyo'])
 assert.deepEqual(ids({query:'东京'}),['done','tokyo'])
 assert.deepEqual(ids({query:'银座'}),['done','tokyo'])
 assert.equal(jp.done,false)
 assert.equal(Book.totals(jp).pending,100)
})
test('待处理含定金、待定价、多收与未收，结清需要定金也处理完',()=>{
 const row=fixture().trips[0]
 row.paid=row.price
 assert.equal(Book.state(row),'deposit')
 Book.settle(row,'returned',100)
 assert.equal(Book.state(row),'paid')
 const other={...row,id:'other',paid:650}
 const unknown={...row,id:'unknown',price:0,pricePending:true,paid:0}
 const unpaid={...row,id:'unpaid',paid:0}
 assert.equal(Book.state(other),'refund')
 assert.equal(Book.state(unknown),'price')
 assert.equal(Book.state(unpaid),'collect')
 const all=[row,other,unknown,unpaid]
 assert.deepEqual(Book.list(all,{mode:'paid'}),[row])
 assert.equal(Book.list(all,{mode:'due'}).length,3)
})
test('浏览器端不再链接地图服务或请求位置',()=>{
 for(const filename of ['app.js','book.js','account.js','index.html']){
  const contents=fs.readFileSync(path.join(__dirname,'../public',filename),'utf8')
  assert.doesNotMatch(contents,/uri\.amap\.com|amap:\/\/|google\.com\/maps|navigator\.geolocation|附近设施/)
 }
})


test('访客只显示今天及以后的未结束记录，账号能查看历史',()=>{
 const sample=fixture().trips[0]
 const now=Date.parse('2026-12-15T04:00:00Z')
 const rows=[sample,{...sample,id:'old',date:'2026-12-14'},{...sample,id:'closed',done:true},{...sample,id:'next',date:'2026-12-21'}]
 assert.deepEqual(Book.visible(rows,false,now).map(t=>t.id),['demo','next'])
 assert.equal(Book.visible(rows,true,now).length,4)
 assert.deepEqual(Book.visible([{date:'2026-12-14',region:Book.japan,title:'私人安排',start:540,end:600,buffer:0}],false,now),[])
 assert.equal(Book.visible(rows,false,Date.parse('2026-12-16T04:00:00Z')).length,1)
})
test('可约配文区分两个渠道，不包含客人、账目或私人安排',()=>{
 const captions=Book.captions({city:'东京',zone:'Asia/Tokyo',kind:'旅拍陪同',date:'2026年12月21日',start:'12:00',end:'16:00',name:'',about:'',wish:'私人偏好',note:'酒店地址',blocks:['私人安排'],deposit:9999})
 for(const str of [captions.red,captions.moments]){
  assert.match(str,/东京/)
  assert.match(str,/旅拍陪同/)
  assert.match(str,/12:00 – 16:00/)
  assert.match(str,/日本时间/)
  assert.doesNotMatch(str,/私人|酒店|9999|undefined/)
 }
 assert.match(captions.red,/#东京旅行/)
 assert.doesNotMatch(captions.moments,/#东京旅行/)
})


