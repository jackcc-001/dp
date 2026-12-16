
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
test('取消后只分配原定金余额，不能撤销原流水、重复处理或把已抵扣当成收入',()=>{
 const book=fixture(),t=book.trips[0]
 Book.settle(t,'applied',19.99)
 Book.settle(t,'returned',20)
 const original=structuredClone(t.deposit)
 t.cancelDeposit=Book.cancelDecision(t,'later')
 t.cancelled=t.done=true
 assert.deepEqual(Book.read(book),book)
 assert.equal(Book.totals(t).pending,60.01)
 assert.equal(Book.totals(t).credit,0)
 assert.equal(Book.totals(t).due,null)
 assert.throws(()=>Book.settle(t,'returned',40))
 assert.throws(()=>Book.undo(t))
 for(const bad of ['-10','0','60.01','60.02','1.001','',Infinity,NaN])assert.throws(()=>Book.cancelDecision(t,'partial',bad))
 t.cancelDeposit=Book.cancelDecision(t,'partial','60')
 assert.equal(t.cancelDeposit.retained,.01)
 assert.deepEqual(t.deposit,original)
 assert.equal(Book.totals(t).pending,0)
 assert.throws(()=>Book.cancelDecision(t,'refund'))
 assert.deepEqual(Book.read({...book,version:'3-cancel-deposits'}),book)
})
test('取消定金记录校验精度、金额守恒和归档状态，拒绝损坏备份',()=>{
 const book=fixture(),t=book.trips[0]
 t.region={...Book.japan}
 Object.assign(t,Book.pricing('fixed','JPY',500))
 assert.throws(()=>Book.cancelDecision(t,'partial',10.1))
 const valid={returned:25,retained:75,at:1000}
 t.cancelDeposit=valid
 assert.throws(()=>Book.read(book))
 t.cancelled=t.done=true
 assert.deepEqual(Book.read(book),book)
 for(const value of [null,undefined,{},[],{pending:false},{pending:true,returned:5},{...valid,at:-3},
  {...valid,retained:74},{...valid,returned:26},{...valid,retained:-1,returned:101},
  {...valid,returned:25.1,retained:74.9},{...valid,retained:'75'},{...valid,pending:true}]){
  t.cancelDeposit=value
  assert.throws(()=>Book.read(book))
 }
 t.deposit.amount=0
 t.cancelDeposit={pending:true}
 assert.throws(()=>Book.read(book))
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
test('东京按人民币时薪记录，实际时长与预留时间分离，未确认时不抵定金',()=>{
 const book=fixture(),t=book.trips[0]
 t.region={...Book.japan,currency:'CNY'}
 Object.assign(t,Book.pricing('hourly','CNY',100))
 assert.equal(Book.read(book).trips[0].region.lang,'ja')
 assert.equal(Book.read(book).trips[0].hourlyRate,100)
 assert.deepEqual(Book.totals(t),{pending:100,credit:0,fee:null,advanced:0,due:null})
 assert.throws(()=>Book.settle(t,'applied',1))
 Book.settle(t,'returned',30)
 t.paid=50
 t.expenses.push({own:false,label:'门票',money:20})
 t.end=1020
 assert.equal(Book.totals(t).due,null)
 Object.assign(t,Book.pricing('hourly','CNY',100,210))
 assert.equal(t.price,350)
 assert.equal(t.end,1020)
 Book.settle(t,'applied',70)
 assert.equal(Book.totals(t).due,250)
 assert.deepEqual(Book.read(book),book)
 Object.assign(t,Book.pricing('hourly','CNY',100,30))
 assert.throws(()=>Book.read(book))
})
test('未报价、只报时薪、已确认零分钟分别处理，过期也不自动计费',()=>{
 const book=fixture(),t=book.trips[0]
 t.deposit.amount=0
 t.done=true
 Object.assign(t,Book.pricing('hourly','CNY',null))
 assert.equal(Book.state(t),'price')
 Object.assign(t,Book.pricing('hourly','CNY',100))
 assert.equal(Book.state(t),'duration')
 assert.equal(Book.list([t],{mode:'due'}).length,1)
 assert.equal(Book.totals(Book.read(book).trips[0]).fee,null)
 Object.assign(t,Book.pricing('hourly','CNY',100,0))
 assert.equal(Book.state(t),'paid')
 assert.equal(Book.totals(t).fee,0)
})
test('按分钟算整单金额，保留币种精度，拒绝异常计费数据及重复延长费',()=>{
 assert.equal(Book.pricing('hourly','CNY',100,20).price,33.33)
 assert.equal(Book.pricing('hourly','CNY',99.99,30).price,50)
 assert.equal(Book.pricing('hourly','JPY',1001,30).price,501)
 assert.equal(Book.pricing('hourly','USD',80,75).price,100)
 assert.throws(()=>Book.pricing('hourly','JPY',100.25,120))
 for(const minutes of [-1,61.5,1441,Infinity])assert.throws(()=>Book.pricing('hourly','CNY',100,minutes))
 assert.throws(()=>Book.pricing('hourly','CNY',null,120))
 assert.throws(()=>Book.pricing('hourly','CNY',9999999,61))
 const book=fixture(),t=book.trips[0]
 Object.assign(t,Book.pricing('hourly','CNY',100,120))
 for(const wrong of [{price:1},{pricePending:true},{hourlyRate:-1},{billing:'other'},{extras:[{minutes:20,money:0}]}]){
  assert.throws(()=>Book.read({...book,trips:[{...t,...wrong}]}))
 }
})
test('旧版一口价与延长费用保持原值，已有收支时锁定本单币种',()=>{
 const book=fixture(),t=book.trips[0]
 delete t.billing
 t.extras.push({minutes:30,money:90})
 const restored=Book.read(book).trips[0]
 assert.equal(restored.billing,'fixed')
 assert.equal(Book.totals(restored).fee,590.25)
 assert.ok(Book.currencyLocked(t))
 t.extras=[]
 assert.ok(Book.currencyLocked(t))
 t.deposit.amount=0
 assert.equal(Book.currencyLocked(t),false)
 t.expenses.push({money:45,own:true,label:'咖啡'})
 assert.ok(Book.currencyLocked(t))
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
test('地图链接只在独立选择器里生成，手帖不定位或预先加载地图',()=>{
 for(const filename of ['app.js','book.js','account.js','index.html']){
  const contents=fs.readFileSync(path.join(__dirname,'../public',filename),'utf8')
  assert.doesNotMatch(contents,/uri\.amap\.com|amap:\/\/|google\.com\/maps|navigator\.geolocation|附近设施/)
 }
 const service=fs.readFileSync(path.join(__dirname,'../public/place-maps.js'),'utf8')
 assert.doesNotMatch(service,/navigator\.geolocation|fetch\(|window\.open\(|<iframe|location\.href/)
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
 assert.match(captions.red,/旅行照/)
 assert.ok(captions.moments.length<captions.red.length)
})
test('小红书按服务给出话题，朋友圈简短且不重复个人资料',()=>{
 const info={city:'京都',zone:'Asia/Tokyo',date:'2026年12月19日  周六',start:'13:00',end:'17:00',kind:'购物陪同',name:'测试昵称',about:'喜欢逛旧书店'}
 const {red,moments}=Book.captions(info)
 assert.match(red,/^京都地陪｜12月19日可约/)
 assert.match(red,/收藏夹/)
 assert.match(red,/我是测试昵称/)
 assert.match(red,/喜欢逛旧书店/)
 assert.match(red,/#京都逛街/)
 assert.doesNotMatch(moments,/#|测试昵称|旧书店/)
 assert.equal(moments.split('\n').length,2)
 assert.match(Book.captions({...info,kind:'接机'}).red,/行李/)
})
test('每项常用服务在小红书有对应场景和话题，朋友圈有简短的专属邀约',()=>{
 const base={city:'大阪',zone:'Asia/Tokyo',date:'2026年12月19日  周六',start:'13:00',end:'17:00'}
 for(const [kind,topic,feature,invitation] of [
  ['城市散步','城市散步','小街','哪条街'],
  ['购物陪同','逛街','收藏夹','店名'],
  ['拍照陪同','旅拍','旅行照','拍照风格'],
  ['美食探店','美食探店','想吃','想吃什么'],
  ['亲子出游','亲子游','带娃','孩子'],
  ['长辈陪同','家庭旅行','歇脚','陪家人'],
  ['动漫巡礼','动漫巡礼','场景','作品'],
  ['日语翻译','日语翻译','到店咨询','日语翻译'],
  ['陪诊就医','生活','报到','需要陪同'],
  ['机场接站','机场接站','航站楼','在哪个航站楼'],
  ['租房看房','租房看房','超市','有想看的房子'],
  ['日语沟通','日语交流','点餐','日语'],
  ['咖啡巡店','咖啡探店','喫茶店','咖啡'],
  ['交通引导','交通出行','换乘','换乘'],
  ['行程规划','行程规划','片区','想去的地方'],
  ['商务陪同','商务出行','展会','哪一段陪同'],
  ['接送陪同','出行','行李','碰面'],
  ['翻译陪同','交流','场合','沟通协助'],
  ['陪诊','生活','医院','先聊时间']
 ]){
  const {red,moments}=Book.captions({...base,kind})
  assert.ok(red.includes(feature)&&red.includes('#大阪'+topic),kind)
  assert.ok(moments.split('\n')[1].endsWith('～')&&moments.split('。').at(-1).includes(invitation),kind)
  assert.doesNotMatch(red+moments,/微信|二维码|扫码|https?:\/\/|www\./i)
  assert.doesNotMatch(moments,/#/)
  for(const text of [red,moments]){
   assert.ok(text.includes(kind))
   assert.doesNotMatch(text,/专业|持证|保证|包接送|包出片|姓名|电话|证件|病历/)
  }
 }
})
test('多个服务保留完整标题，按首项选两种文案，多段与手写服务同样适用',()=>{
 const input={city:'东京',zone:'Asia/Tokyo',name:'公开昵称',about:'喜欢慢慢走',windows:[
  {date:'2026年12月19日 周六',start:'13:00',end:'17:00'},
  {date:'2026年12月21日 周一',start:'10:00',end:'12:00'}
 ]}
 const kind='城市散步 · 购物陪同 · 拍照陪同'
 const {red,moments}=Book.captions({...input,kind})
 for(const text of [red,moments]){
  assert.ok(text.includes(kind))
  assert.match(text,/12月19日 周六  13:00 – 17:00/)
  assert.match(text,/12月21日 周一  10:00 – 12:00/)
  assert.doesNotMatch(text,/收藏夹|旅行照|#东京旅拍|拍照风格/)
 }
 assert.match(red,/#东京城市散步/)
 assert.match(moments,/想逛哪条街/)
 assert.doesNotMatch(moments,/公开昵称|喜欢慢慢走|#/)
 const reversed=Book.captions({...input,kind:'购物陪同 · 城市散步'})
 assert.match(reversed.red,/#东京逛街/)
 assert.match(reversed.moments,/店名/)
 assert.match(Book.captions({...input,kind:'周末 City Walk、拍照陪同'}).red,/#东京城市散步/)
 const custom=Book.captions({...input,kind:'周末看展 · 拍照陪同'})
 assert.match(custom.red,/#东京自由行/)
 assert.match(custom.moments,/周末看展 · 拍照陪同/)
 assert.doesNotMatch(custom.red+custom.moments,/旅行照|拍照风格|undefined/)
})
test('下一站略过碰面地点和备选，进度随手帖保留且可撤销',()=>{
 const book=fixture(),t=book.trips[0]
 assert.deepEqual(Book.routeProgress(t),{total:0,visited:0,next:-1})
 t.stops.push({title:'备选',skip:true},{title:'地点甲'},{title:'地点乙',rest:true})
 assert.deepEqual(Book.routeProgress(t),{total:2,visited:0,next:2})
 t.stops[2].done=true
 assert.deepEqual(Book.routeProgress(Book.read(book).trips[0]),{total:2,visited:1,next:3})
 t.stops[3].done=true
 assert.deepEqual(Book.routeProgress(t),{total:2,visited:2,next:-1})
 assert.ok(!t.done)
 t.stops[2].done=false
 assert.equal(Book.routeProgress(t).next,2)
})
test('行程时间提示用当地日期和约定延长时间，不会自动结束行程',()=>{
 const t={...fixture().trips[0],region:Book.japan,extras:[{minutes:30,money:0}]}
 const phase=iso=>Book.tripPhase(t,Date.parse(iso+'Z'))
 assert.equal(phase('2026-12-14T14:59'),'明天')
 assert.equal(phase('2026-12-14T15:00'),'今天碰面')
 assert.equal(phase('2026-12-15T03:29'),'约定时段内')
 assert.equal(phase('2026-12-15T03:30'),'今天的行程')
 assert.equal(phase('2026-12-15T15:00'),'过往行程')
 assert.ok(!t.done)
 t.done=true
 assert.equal(phase('2026-12-15T15:00'),'已结束')
})


