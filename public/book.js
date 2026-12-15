
'use strict'
// 浏览器和服务器共用同一套账目规则。旧版金额以日元为单位，导入时不换算。
const Book = (() => {
 const china={city:'上海',zone:'Asia/Shanghai',currency:'CNY',map:'amap',lang:'zh'}
 const japan={city:'东京',zone:'Asia/Tokyo',currency:'JPY',map:'google',lang:'ja'}
 const places=[
  japan,...['大阪','京都','横滨','镰仓','名古屋','福冈','札幌','神户','奈良','冲绳','箱根','富士河口湖'].map(city=>({...japan,city})),
  china,...['北京','广州','深圳','杭州','成都','重庆','西安','南京','苏州','厦门','青岛','昆明','武汉','长沙','三亚'].map(city=>({...china,city})),

  ...[['中国香港','Asia/Hong_Kong','HKD','zh'],['台北','Asia/Taipei','TWD','zh'],['新加坡','Asia/Singapore','SGD'],['首尔','Asia/Seoul','KRW'],['曼谷','Asia/Bangkok','THB'],['吉隆坡','Asia/Kuala_Lumpur','MYR'],['巴黎','Europe/Paris','EUR'],['伦敦','Europe/London','GBP'],['纽约','America/New_York','USD'],['洛杉矶','America/Los_Angeles','USD'],['温哥华','America/Vancouver','CAD'],['悉尼','Australia/Sydney','AUD']].map(([city,zone,currency,lang='en'])=>({city,zone,currency,map:'google',lang}))
 ]
 const currencies=[...new Set([...places.map(r=>r.currency),...Intl.supportedValuesOf('currency')])]
 const zones=[...new Set([...places.map(r=>r.zone),'UTC',...Intl.supportedValuesOf('timeZone')])]
 function blank(region=japan){
  return {version:3,region:{...region},profile:{name:'',about:''},id:'',trips:[],blocks:[]}
 }
const clocks=new Map()
function wall(region,stamp=Date.now()){
 if(!clocks.has(region.zone))clocks.set(region.zone,new Intl.DateTimeFormat('sv-SE',{timeZone:region.zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}))
 const parts=Object.fromEntries(clocks.get(region.zone).formatToParts(stamp).map(part=>[part.type,part.value]))
 return new Date(`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:00Z`)
}

function instant(date,minutes,region){
 const local=Date.parse(date+'T00:00:00Z')+minutes*60000
 let stamp=local
 for(let i=0;i<3;i++)stamp+=local-wall(region,stamp).getTime()
 return wall(region,stamp).getTime()===local?stamp:NaN
}
 const digits=currency=>new Intl.NumberFormat('zh-CN',{style:'currency',currency}).resolvedOptions().maximumFractionDigits
 function totals(t){
  const scale=10**digits(t.region.currency)
  const minor=n=>Math.round(n*scale)
  const sum=rows=>rows.reduce((amount,row)=>amount+minor(row.money),0)
  const fee=minor(t.price)+sum(t.extras)
  const advanced=sum(t.expenses.filter(row=>!row.own))
  const deposit=t.deposit||{}
  const received=minor(deposit.amount||0),applied=minor(deposit.applied||0),returned=minor(deposit.returned||0)
  const pending=received-applied-returned
  const remaining=fee-minor(t.paid)-applied
  return {pending:pending/scale,credit:Math.max(0,Math.min(pending,remaining))/scale,fee:fee/scale,advanced:advanced/scale,due:(remaining+advanced)/scale}
 }
 function settle(t,mode,amount){
  const {pending,credit}=totals(t)
  const scale=10**digits(t.region.currency)
  if(!['applied','returned'].includes(mode)||!Number.isFinite(amount)||amount<=0||Math.round(amount*scale)/scale!==amount||amount>pending||(mode==='applied'&&amount>credit))throw Error('请核对定金余额和可抵扣的服务费。')
  t.deposit[mode]=Math.round(((t.deposit[mode]||0)+amount)*scale)/scale
  t.deposit.log.push({mode,amount,at:Date.now()})
 }
 function undo(t){
  const last=t.deposit.log.pop()
  if(!last)return
  const scale=10**digits(t.region.currency)
  t.deposit[last.mode]=Math.round((t.deposit[last.mode]-last.amount)*scale)/scale
 }
 function read(raw){
  function check(test){if(!test)throw Error('手帖格式或金额有误，请检查备份。')}
  function string(value,max=500){check(typeof value==='string'&&value.length<=max);return value}
  function list(value){check(Array.isArray(value)&&value.length<=10000);return value}
  function integer(n,max=1439){check(Number.isInteger(n)&&n>=0&&n<=max);return n}
  function region(r){
   check(r&&string(r.city,32).trim()&&currencies.includes(r.currency)&&['zh','en','ja'].includes(r.lang)&&['amap','google'].includes(r.map))
   check(/^[A-Za-z0-9_+./-]+$/.test(string(r.zone,80)))
   new Intl.DateTimeFormat('en',{timeZone:r.zone})
   return {city:r.city,zone:r.zone,currency:r.currency,map:r.map,lang:r.lang}
  }
  check(raw&&(!raw.version||raw.version===3))
  const book=blank(region(raw.region||japan))
  const ids=new Set()
  function base(entry){
   check(/^[a-zA-Z0-9_-]+$/.test(string(entry.id,80))&&!ids.has(entry.id))
   ids.add(entry.id)
   check(/^\d{4}-\d\d-\d\d$/.test(string(entry.date))&&new Date(entry.date).toISOString().slice(0,10)===entry.date)
   check(integer(entry.start)<integer(entry.end))
   return {id:entry.id,date:entry.date,title:string(entry.title),start:entry.start,end:entry.end,region:region(entry.region||book.region)}
  }
  book.profile={name:string(raw.profile.name,60),about:string(raw.profile.about)}
  book.blocks=list(raw.blocks).map(b=>({...base(b),buffer:integer(b.buffer,360)}))
  book.trips=list(raw.trips).map(t=>{
   const trip=base(t)
   const scale=10**digits(trip.region.currency)
   function amount(value){
    check(typeof value==='number'&&value>=0&&value<=9999999&&Math.round(value*scale)/scale===value)
    return value
   }
   const dep=t.deposit||{amount:0,plan:'returned',log:[]}
   check(['applied','returned'].includes(dep.plan))
   const deposit={amount:amount(dep.amount),plan:dep.plan,applied:0,returned:0,log:[]}
   for(const record of list(dep.log)){
    check(['applied','returned'].includes(record.mode)&&amount(record.amount)>0)
    deposit[record.mode]=Math.round((deposit[record.mode]+record.amount)*scale)/scale
    deposit.log.push({amount:record.amount,mode:record.mode,at:integer(record.at,8640000000000000)})
   }
   check(deposit.applied===(dep.applied||0)&&deposit.returned===(dep.returned||0))
   Object.assign(trip,{kind:string(t.kind,80),people:integer(t.people,200),wish:string(t.wish||''),note:string(t.note||''),look:string(t.look||''),done:!!t.done,price:amount(t.price),pricePending:!!t.pricePending&&t.price===0,paid:amount(t.paid),deposit,
    tasks:list(t.tasks||[]).map(row=>({text:string(row.text),done:!!row.done})),
    stops:list(t.stops).map(row=>({title:string(row.title),text:string(row.text||''),skip:!!row.skip,rest:!!row.rest,done:!!row.done})),
    expenses:list(t.expenses).map(row=>({label:string(row.label),money:amount(row.money),own:!!row.own})),
    extras:list(t.extras).map(row=>({minutes:integer(row.minutes),money:amount(row.money)}))})
   const ledger=totals(trip)
   check(trip.stops.length&&trip.people&&ledger.pending>=0&&ledger.fee>=deposit.applied&&trip.end+trip.extras.reduce((sum,r)=>sum+r.minutes,0)<1440)
   return trip
  })
  book.id=book.trips.find(t=>t.id===raw.id)?.id||book.trips[0]?.id||''
  return book
 }


 // 历史包括已手动结束的行程，以及日期已经过去但还未点结束的行程。
 function isPast(t,now=Date.now()){
  return t.done||t.date<wall(t.region,now).toISOString().slice(0,10)
 }
 function state(t){
  const {pending,due}=totals(t)
  if(pending>0)return 'deposit'
  if(t.pricePending)return 'price'
  return due>0?'collect':due<0?'refund':'paid'
 }
 function list(rows,filters={},now=Date.now()){
  const {mode='all',month='',query=''}=filters
  const key=query.trim().toLowerCase()
  return rows.filter(t=>{
   if(t.id==='sample'||(month&&!t.date.startsWith(month)))return false
   if(mode==='past'&&!isPast(t,now)||mode==='upcoming'&&isPast(t,now))return false
   if(mode==='due'&&state(t)==='paid'||mode==='paid'&&state(t)!=='paid')return false
   if(!key)return true
   return [t.title,t.region.city,t.date,t.kind,...t.stops.map(stop=>stop.title)].some(s=>s.toLowerCase().includes(key))
  }).sort((a,b)=>mode==='upcoming'?a.date.localeCompare(b.date)||a.start-b.start:b.date.localeCompare(a.date)||b.start-a.start)
 }

 function visible(rows,signedIn,now=Date.now()){
  return signedIn?rows:rows.filter(t=>!isPast(t,now))
 }
 function captions({city,zone,kind,date,start,end,name,about}){
  const local=zone==='Asia/Tokyo'?'日本时间':city+'当地时间'
  const slot=`${date}  ${start} – ${end}（${local}）`
  const intro=[name?'你好，我是'+name+'。':'',about].filter(Boolean).join('\n')
  const tag=city.replace(/[\s#]/g,'')
  return {
   red:[`${city}地陪｜${kind}`,slot+' 可约',intro,'想去哪里、喜欢什么节奏，都可以提前告诉我。出发前，我们再确认一下时间和碰面地点。',`#${tag}旅行 #${tag}地陪`].filter(Boolean).join('\n\n'),
   moments:[`${date} 我在${city}有一段空档，${start} – ${end}（${local}）。`,`可以约${kind}。`, '如果你或朋友刚好来玩，欢迎来找我聊聊想去的地方。'].join('\n')
  }
 }
 return {visible,captions,list,isPast,state,wall,instant,places,china,japan,currencies,zones,blank,read,digits,totals,settle,undo}
})()
if(typeof module!=='undefined')module.exports=Book

