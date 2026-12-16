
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
 function workDefaults(currency){
  return {billing:'hourly',currency,hourlyRate:null,price:null,deposit:null,plan:'returned',start:600,end:1080,minMinutes:180,buffer:0}
 }
 function blank(region=japan){
  return {version:3,region:{...region},profile:{name:'',about:''},defaults:workDefaults(region.currency),favorites:[],id:'',trips:[],blocks:[]}
 }
 function checkDefaults(value,currency){
  const {billing,hourlyRate,price,deposit,plan,start,end,minMinutes,buffer}=value
  if(value.currency!==currency||!currencies.includes(currency)||!['hourly','fixed'].includes(billing)||
     !['returned','applied'].includes(plan)||(billing==='hourly'?price:hourlyRate)!==null)throw Error('请检查计费方式、币种和定金约定。')
  pricing(billing,currency,billing==='hourly'?hourlyRate:price)
  pricing('fixed',currency,deposit)
  if(![start,end,minMinutes,buffer].every(Number.isInteger)||start<0||end>=1440||start>=end)throw Error('接单时段的结束时间要晚于开始时间。')
  if(minMinutes<1||minMinutes>end-start)throw Error('最短接单时长不能超过每天的接单时段。')
  if(buffer<0||buffer>360)throw Error('请预留 0 到 360 分钟的通勤时间。')
  return {billing,currency,hourlyRate,price,deposit,plan,start,end,minMinutes,buffer}
 }
 // 以白名单生成新单草稿。上一单的集合点、备注、金额明细和进度都不复用。
 function tripDraft(book,source){
  const {defaults}=book
  if(!source)return {region:{...book.region},billing:defaults.billing,hourlyRate:defaults.hourlyRate,price:defaults.price,kind:'陪同',route:[]}
  return {
   region:{...source.region},kind:source.kind,billing:source.billing,
   hourlyRate:source.billing==='hourly'?source.hourlyRate:null,price:null,
   route:source.stops.slice(1).filter(stop=>!stop.skip).map(stop=>stop.title.replace(/[\r\n]+/g,' ').trim()).filter(Boolean)
  }
 }
 function favoriteKey({city,title}){
  return JSON.stringify([city.trim(),title.trim()].map(s=>s.normalize('NFKC').toLowerCase()))
 }
 const categories=['美食','景点','购物','休息','交通','住宿','其他']
 const placeTags=['雨天可去','适合亲子','少走路','适合拍照','有座位','有洗手间','可预约','夜间推荐']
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
 // 档期只负责预留时间。计费只看明确填写的时薪和实际分钟数。
 function pricing(billing,currency,value,minutes=null){
  const scale=10**digits(currency)
  if(value!==null&&(!Number.isFinite(value)||value<0||value>9999999||Math.round(value*scale)/scale!==value)){
   throw Error('请核对金额和币种允许的小数位数。')
  }
  if(billing==='fixed')return {billing,hourlyRate:null,billedMinutes:null,price:value??0,pricePending:value===null}
  if(billing!=='hourly')throw Error('请核对计费方式。')
  if(minutes!==null&&(!Number.isInteger(minutes)||minutes<0||minutes>1440))throw Error('单次计费时长应在 0 到 24 小时之间。')
  if(minutes!==null&&value===null)throw Error('请先填写每小时收费。')
  // 先转成分或日元，乘以分钟数后只在最终金额处四舍五入。
  const price=minutes===null?0:Math.round(Math.round(value*scale)*minutes/60)/scale
  if(price>9999999)throw Error('服务费超过可记录的金额，请核对时薪和时长。')
  return {billing,hourlyRate:value,billedMinutes:minutes,price,pricePending:minutes===null}
 }
 function currencyLocked(t){
  return !!(t&&(t.paid||t.deposit.amount||t.expenses.length||t.extras.length))
 }
 function totals(t){
  const scale=10**digits(t.region.currency)
  const minor=n=>Math.round(n*scale)
  const sum=rows=>rows.reduce((amount,row)=>amount+minor(row.money),0)
  const fee=minor(t.price)+sum(t.extras)
  const advanced=sum(t.expenses.filter(row=>!row.own))
  const deposit=t.deposit||{}
  const received=minor(deposit.amount||0),applied=minor(deposit.applied||0),returned=minor(deposit.returned||0)
  const resolution=t.cancelDeposit
  const pending=received-applied-returned-minor(resolution?.returned||0)-minor(resolution?.retained||0)
  if(resolution)return {pending:pending/scale,credit:0,fee:t.pricePending?null:fee/scale,advanced:advanced/scale,due:null}
  if(t.pricePending)return {pending:pending/scale,credit:0,fee:null,advanced:advanced/scale,due:null}
  const remaining=fee-minor(t.paid)-applied
  return {pending:pending/scale,credit:Math.max(0,Math.min(pending,remaining))/scale,fee:fee/scale,advanced:advanced/scale,due:(remaining+advanced)/scale}
 }
 function settle(t,mode,amount){
  if(t.cancelled)throw Error('取消前的定金流水已归档。')
  const {pending,credit}=totals(t)
  const scale=10**digits(t.region.currency)
  if(!['applied','returned'].includes(mode)||!Number.isFinite(amount)||amount<=0||Math.round(amount*scale)/scale!==amount||amount>pending||(mode==='applied'&&amount>credit))throw Error('请核对定金余额和可抵扣的服务费。')
  t.deposit[mode]=Math.round(((t.deposit[mode]||0)+amount)*scale)/scale
  t.deposit.log.push({mode,amount,at:Date.now()})
 }
 function undo(t){
  if(t.cancelled)throw Error('取消前的定金流水已归档。')
  const last=t.deposit.log.pop()
  if(!last)return
  const scale=10**digits(t.region.currency)
  t.deposit[last.mode]=Math.round((t.deposit[last.mode]-last.amount)*scale)/scale
 }
 // 只分配取消时尚未处理的部分。原有退还和抵扣流水保持原样。
 function cancelDecision(t,choice,raw){
  const {pending}=totals(t)
  if(!pending||(t.cancelled?!t.cancelDeposit?.pending:t.done))throw Error('这笔定金已处理或行程已变化，请重新核对。')
  if(choice==='later'&&!t.cancelled)return {pending:true}
  const scale=10**digits(t.region.currency)
  const balance=Math.round(pending*scale)
  let refund
  if(choice==='refund')refund=balance
  else if(choice==='retain')refund=0
  else if(choice==='partial'){
   const amount=Number(raw)
   refund=Math.round(amount*scale)
   if(!Number.isFinite(amount)||refund/scale!==amount||refund<=0||refund>=balance){
    throw Error('部分退还金额需大于 0、小于待处理定金，且符合本单币种精度。')
   }
  }else throw Error('请选择定金处理方式。')
  return {returned:refund/scale,retained:(balance-refund)/scale,at:Date.now()}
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
  check(raw&&(!raw.version||raw.version===3||raw.version==='3-cancelled'||raw.version==='3-cancel-deposits'))
  const book=blank(region(raw.region||japan))
  if(raw.defaults!==undefined)book.defaults=checkDefaults(raw.defaults,book.region.currency)
  const ids=new Set()
  const favoriteNames=new Set()
  book.favorites=list(raw.favorites===undefined?[]:raw.favorites).map(item=>{
   const {id}=item
   check(typeof id==='string'&&/^[a-zA-Z0-9_-]+$/.test(id)&&id.length<=80&&!ids.has(id))
   const city=string(item.city,32).trim(),title=string(item.title,60).trim(),note=string(item.note,200).trim()
   const name=favoriteKey({city,title})
   check(city&&title&&!/[\r\n]/.test(city+title)&&!favoriteNames.has(name))
   ids.add(id);favoriteNames.add(name)
   const place={id,city,title,note}
   if(item.details!==undefined){
    const data=item.details,details={}
    check(data&&typeof data==='object'&&!Array.isArray(data))
    if(data.address!==undefined){
     const address=string(data.address,150).trim()
     check(!/[\r\n]/.test(address))
     if(address)details.address=address
    }
    if(data.category!==undefined){
     check(categories.includes(data.category))
     details.category=data.category
    }
    if(data.tags!==undefined){
     check(Array.isArray(data.tags)&&data.tags.length<=placeTags.length&&data.tags.every(tag=>placeTags.includes(tag)))
     if(data.tags.length)details.tags=[...new Set(data.tags)]
    }
    if(data.pin!==undefined){
     check(typeof data.pin==='boolean')
     if(data.pin)details.pin=true
    }
    if(data.photoId!==undefined){
     check(typeof data.photoId==='string'&&/^[a-f0-9]{32}$/.test(data.photoId))
     details.photoId=data.photoId
    }
    if(Object.keys(details).length)place.details=details
   }
   return place
  })
  function base(entry){
   check(/^[a-zA-Z0-9_-]+$/.test(string(entry.id,80))&&!ids.has(entry.id))
   ids.add(entry.id)
   check(/^\d{4}-\d\d-\d\d$/.test(string(entry.date))&&new Date(entry.date).toISOString().slice(0,10)===entry.date)
   check(integer(entry.start)<integer(entry.end))
   return {id:entry.id,date:entry.date,title:string(entry.title),start:entry.start,end:entry.end,region:region(entry.region||book.region)}
  }
  book.profile={name:string(raw.profile.name,60),about:string(raw.profile.about)}
  // 可约卡只记常用展示选项。金额和时长始终从当前常用设置取，不复制账单或定金。
  if(raw.profile.offer!==undefined){
   const value=raw.profile.offer,offer={}
   check(value&&typeof value==='object'&&!Array.isArray(value))
   for(const [key,limit] of [['kind',86],['terms',80]]){
    if(value[key]===undefined)continue
    const text=string(value[key],limit).trim()
    if(text)offer[key]=text
   }
   for(const key of ['showPrice','showMinimum']){
    if(value[key]===undefined)continue
    check(typeof value[key]==='boolean')
    if(value[key])offer[key]=true
   }
   if(Object.keys(offer).length)book.profile.offer=offer
  }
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
   // 旧记录未保存计费方式，原金额一律按一口价读取。
   const billing=t.billing===undefined?'fixed':t.billing
   if(billing==='hourly'){
    check(!trip.extras.length)
    const rate=t.hourlyRate===null?null:amount(t.hourlyRate)
    const minutes=t.billedMinutes===null?null:integer(t.billedMinutes,1440)
    const calculated=pricing(billing,trip.region.currency,rate,minutes)
    check(t.price===calculated.price&&t.pricePending===calculated.pricePending)
    Object.assign(trip,calculated)
   }else{
    check(billing==='fixed'&&t.hourlyRate==null&&t.billedMinutes==null)
    Object.assign(trip,pricing(billing,trip.region.currency,trip.pricePending?null:trip.price))
   }
   const ledger=totals(trip)
   check(trip.stops.length&&trip.people&&ledger.pending>=0&&(ledger.fee??0)>=deposit.applied&&trip.end+trip.extras.reduce((sum,r)=>sum+r.minutes,0)<1440)
   // 老归档必须已经结清。新归档必须显式标明待协商，或完整分配原余额，不能吞掉尾差。
   if(t.cancelDeposit!==undefined){
    const record=t.cancelDeposit
    check(t.cancelled===true&&t.done===true&&ledger.pending>0&&record&&typeof record==='object'&&!Array.isArray(record))
    if(record.pending===true){
     check(Object.keys(record).length===1)
     trip.cancelDeposit={pending:true}
    }else{
     check(Object.keys(record).length===3)
     const returned=amount(record.returned),retained=amount(record.retained)
     check(Math.round(returned*scale)+Math.round(retained*scale)===Math.round(ledger.pending*scale))
     trip.cancelDeposit={returned,retained,at:integer(record.at,8640000000000000)}
    }
   }
   if(t.cancelled!==undefined){
    check(typeof t.cancelled==='boolean')
    if(t.cancelled){
     check(t.done===true&&(ledger.pending===0||trip.cancelDeposit))
     trip.cancelled=true
    }
   }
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
  if(t.cancelled)return 'cancelled'
  const {pending,due}=totals(t)
  if(pending>0)return 'deposit'
  if(t.pricePending&&t.billing==='hourly'&&t.hourlyRate!==null)return 'duration'
  if(t.pricePending)return 'price'
  return due>0?'collect':due<0?'refund':'paid'
 }
 function list(rows,filters={},now=Date.now()){
  const {mode='all',month='',query=''}=filters
  const key=query.trim().toLowerCase()
  return rows.filter(t=>{
   if(t.id==='sample'||(month&&!t.date.startsWith(month)))return false
   if(mode==='cancelled'&&!t.cancelled||t.cancelled&&['paid','upcoming'].includes(mode))return false
   if(mode==='due'&&t.cancelled&&!t.cancelDeposit?.pending)return false
   if(mode==='past'&&!isPast(t,now)||mode==='upcoming'&&isPast(t,now))return false
   if(mode==='due'&&state(t)==='paid'||mode==='paid'&&state(t)!=='paid')return false
   if(!key)return true
   return [t.title,t.region.city,t.date,t.kind,...t.stops.map(stop=>stop.title)].some(s=>s.toLowerCase().includes(key))
  }).sort((a,b)=>mode==='upcoming'?a.date.localeCompare(b.date)||a.start-b.start:b.date.localeCompare(a.date)||b.start-a.start)
 }

 function visible(rows,signedIn,now=Date.now()){
  return signedIn?rows:rows.filter(t=>!isPast(t,now))
 }
 // 碰面点单独展示，备选地点不计入进度。标记到过只改变自己的手帖。
 function routeProgress(t){
  let total=0,visited=0,next=-1
  t.stops.forEach((stop,index)=>{
   if(!index||stop.skip)return
   total++
   if(stop.done)visited++
   else if(next===-1)next=index
  })
  return {total,visited,next}
 }
 function tripPhase(t,now=Date.now()){
  if(t.cancelled)return '已取消'
  if(t.done)return '已结束'
  const localDay=wall(t.region,now).toISOString().slice(0,10)
  if(t.date<localDay)return '过往行程'
  if(t.date>localDay)return Date.parse(t.date)-Date.parse(localDay)===86400000?'明天':'待出行'
  const finish=t.end+t.extras.reduce((sum,item)=>sum+item.minutes,0)
  if(now<instant(t.date,t.start,t.region))return '今天碰面'
  return now<instant(t.date,finish,t.region)?'约定时段内':'今天的行程'
 }
 function captions({city,zone,kind,date,start,end,name,about,windows,quote='',terms=''}){
  if(windows?.length)({date,start,end}=windows[0])
  const local=zone==='Asia/Tokyo'?'日本时间':city+'当地时间'
  const tag=city.replace(/[\s#]/g,'')
  const shortDate=date.replace(/^\d{4}年/,'').replace(/\s+/g,' ')
  const first=kind.split(/[·、，,／/]+/).find(part=>part.trim())||''
  // 第一项服务决定开场与话题。只使用勾选的公开内容，朋友圈省去个人履历。
  const ideas=[
   [/机场接站|机场接人/,'带着行李落地，先对好航站楼和出口，见面后一起找车站。','机场接站','在哪个航站楼碰面，提前对一下～'],
   [/租房|看房/,'看完房，可以顺路走一遍到车站的路，看看附近的超市和便利店。','租房看房','有想看的房子，一起约个时间～'],
   [/陪诊|就医/,'可以一起找医院入口、看报到和缴费指引。个人资料不用写在评论里。','生活','需要陪同的话，先聊时间和区域就好～'],
   [/接送|接机|送机/,'行李多的话，我们提前选个有电梯、好找的出口碰面。','出行','有行李一起走，先对好碰面地点～'],
   [/商务|参展|会展/,'跑展会或赴约，可以提前看看换乘和找入口要花多久。','商务出行','需要哪一段陪同，提前说一声～'],
   [/亲子|带娃|带孩子/,'带娃出门可以少排几站，给午睡、吃饭和临时想玩的地方留点时间。','亲子游','想带孩子去哪儿玩，一起商量～'],
   [/长辈|爸妈|老人/,'带爸妈出门，咱们尽量少换车，沿途找几处能坐下歇脚的地方。','家庭旅行','想陪家人慢慢逛，一起看看路线～'],
   [/动漫|动画|巡礼/,'挑两三个喜欢的场景，趁着光线好去走一走，也给附近居民留点空间。','动漫巡礼','想看哪部作品里的街景，告诉我呀～'],
   [/咖啡|喫茶/,'找一家老式喫茶店坐坐，再沿着周边的街巷逛一圈。','咖啡探店','有想喝的咖啡，一起去呀～'],
   [/美食|探店|小吃|餐厅/,'从最想吃的那家店出发，顺路逛逛附近，给排队也留点时间。','美食探店','想吃什么，咱们一起挑～'],
   [/旅拍|拍照|摄影/,'想留几张自然的旅行照？可以边逛边拍，喜欢的街景多停一会儿。','旅拍','有喜欢的拍照风格，可以先给我看看～'],
   [/日语翻译|日文翻译/,'点餐、问路、到店咨询，可以先说说你想问什么。','日语翻译','需要哪方面的日语翻译，提前聊聊～'],
   [/日语|日文/,'点餐、问路、逛店遇到听不懂的地方，我们可以一起确认。','日语交流','哪儿需要用到日语，跟我说说～'],
   [/翻译|口译/,'有场重要的见面？可以先说说场合和需要确认的事。','交流','需要怎样的沟通协助，提前聊聊～'],
   [/交通|换乘|搭车|乘车/,'在哪站换乘、从几号口出来，出发前一起捋一遍。','交通出行','哪段换乘没把握，咱们一起看看～'],
   [/行程规划|路线规划|行程安排|路线设计/,'先选几站最想去的地方，按片区排一排，再留一点自由活动的时间。','行程规划','想去的地方列好了吗？一起排排路线～'],
   [/购物|逛店|逛街/,'收藏夹里的店很多？挑两三家最想逛的，串成一条顺路的路线。','逛街','有想逛的店，发我店名就好～'],
   [/散步|漫步|街区|city\s*walk/i,'从你喜欢的一家店出发，沿着小街慢慢走，累了就找个地方坐坐。','城市散步','想逛哪条街，咱们一起走走～']
  ]
  const [,opening,topic,invite]=ideas.find(([pattern])=>pattern.test(first))||
   [null,'想去哪里、喜欢什么节奏，都可以先聊聊。','自由行','想一起去的话，提前说一声～']
  const multi=windows?.length>1
  const spansYears=multi&&windows.some(s=>s.date.slice(0,4)!==date.slice(0,4))
  const lines=multi?windows.map(s=>(spansYears?s.date:s.date.replace(/^\d{4}年/,'')).replace(/\s+/g,' ')+'  '+s.start+' – '+s.end).join('\n'):
   date.replace(/\s+/g,' ')+'  '+start+' – '+end
  const title=city+'地陪｜'+(multi?'近期':shortDate.split(' ')[0])+'可约'
  const intro=[name?'我是'+name:'',about].filter(Boolean).join('\n')
  const details=['📍 可以陪你做的事\n'+kind,quote?'💰 '+quote:'',terms?'预约说明｜'+terms:''].filter(Boolean).join('\n')
  const when=multi?city+'这几天有空（'+local+'）\n'+lines:shortDate+' 我在'+city+'有空，'+start+' – '+end+'（'+local+'）。'
  return {
   red:[title,opening,intro?'关于我'+(name?'｜':'\n')+intro:'',details,'🗓 可约时间（'+local+'）\n'+lines,
    '#'+tag+'旅行 #'+tag+'地陪 #'+tag+topic].filter(Boolean).join('\n\n'),
   moments:[when,'可以约'+kind+'。'+invite,quote,terms].filter(Boolean).join('\n')
  }
 }
 return {visible,captions,routeProgress,tripPhase,list,isPast,state,wall,instant,places,china,japan,currencies,zones,blank,read,digits,pricing,currencyLocked,totals,settle,undo,cancelDecision,workDefaults,checkDefaults,tripDraft,favoriteKey,categories,placeTags}
})()
if(typeof module!=='undefined')module.exports=Book

