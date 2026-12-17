
'use strict'
const get=selector=>document.querySelector(selector)
const escapeText=value=>String(value??'').replace(/[&<>"']/g,letter=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[letter]))
const icons={
 camera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2M10 18h4M12 6v8M8 10h8',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 share:'M12 15V3m-5 5 5-5 5 5M5 10H3v11h18V10h-2',
 chat:'M6 4h12q3 0 3 3v8q0 3-3 3H10l-6 3v-4q-1-1-1-3V7q0-3 3-3Zm2 5h8m-8 4h5',
 train:'M6 3h12q2 0 2 3v9q0 3-3 3H7q-3 0-3-3V6q0-3 2-3ZM4 11h16M12 4v7m-4 4h.2m7.6 0h.2M8 18l-3 4m11-4 3 4',
 wc:'M12 3v18M4 5a1.4 1.4 0 1 0 2.8 0A1.4 1.4 0 0 0 4 5ZM2 15l2-6h3l2 6H2zm3.5 0v5m12-15a1.4 1.4 0 1 0 2.8 0 1.4 1.4 0 1 0-2.8 0ZM16 15V9h5v6m-3.6-1v6m2.3-6v6',
 lift:'M4 3h16v18H4ZM9 16V8m-2 2 2-2 2 2m4-2v8m-2-2 2 2 2-2',
 case:'M5 7h14v13H5zM9 7V3h6v4m-6 4v5m6-5v5M7 20v2m10-2v2',
 route:'M6 8a3 3 0 1 0 0-6 3 3 0 1 0 0 6Zm12 14a3 3 0 1 0 0-6 3 3 0 1 0 0 6ZM9 5h8a3.5 3.5 0 0 1 0 7H7a3.5 3.5 0 0 0 0 7h8',
 cal:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v5m10-5v5M3 11h18m-13 5h2m4 0h2',
 bill:'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2zM9 10h6m-6 4h5',
 eye:'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-5v5l3 2',
 people:'M13.5 8a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 1 1 7.2 0ZM3 20c0-7.5 13-7.5 13 0m1-15q6 3 0 6m1 4q4 1 4 5',
 pin:'M19.5 10c0 5-7.5 12-7.5 12S4.5 15 4.5 10a7.5 7.5 0 1 1 15 0Zm-5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
 check:'m4.5 12 5 5L20 6.5',
 cup:'M3 9h14v6q0 5-6 5H9q-6 0-6-5ZM17 10h2a3 3 0 1 1 0 6h-2M6 6V3m4 3V2m4 4V3',
 bag:'M5 8h14l1 13H4L5 8Zm4 1V6a3 3 0 0 1 6 0v3',
 heart:'M12 21C10 19 2 14 2 8.5 2 3 9 1 12 6c3-5 10-3 10 2.5C22 14 14 19 12 21Z',
 plus:'M12 5v14M5 12h14',close:'M5 5l14 14M19 5 5 19',
 edit:'M4 20l4-1L20 7l-3-3L5 16l-1 4ZM14 7l3 3m-5 10h8',
 lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Zm2 0V7a4 4 0 1 1 8 0v3m-4 4v3',
 book:'M12 20c-2-2-5-3-10-2V4q6-1 10 2 4-3 10-2v14q-7-1-10 2Zm0-14v14',
 copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2Zm5-3q0-2-2-2H5q-2 0-2 2v8q0 2 2 2',
 tune:'M3 7h4m4 0h10m-10 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-8 10h10m4 0h4m-4 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
 leaf:'M20 3q2 20-14 15Q0 7 20 3ZM3 21l12-11',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM2 12h2m16 0h2M12 2v2m0 16v2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15',
 more:'M5 12h.1m6.9 0h.1m6.9 0h.1'
}
function icon(name,size=19){
 return name?`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name==='more'?3.5:1.8}" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[name]}"/></svg>`:''
}
function btn(doWhat,label,type='plain',symbol='',more=''){
 return `<button type="button" class="${type}" data-do="${doWhat}" ${more}>${icon(symbol)}${label}</button>`
}
// 访客在弹窗里跨过午夜时，trip() 可能已经指向下一单。
const activeTripButton=(t,key,label,type,symbol)=>btn(key,label,type,symbol,`data-trip-id="${t.id}"`)
const glyph=(action,name,label)=>btn(action,'','icon',name,`aria-label="${escapeText(label)}"`)
const min=value=>Number(value.split(':')[0])*60+Number(value.split(':')[1])
const two=value=>String(value).padStart(2,'0')
const time=value=>two(Math.floor(value/60))+':'+two(value%60)

const unit=currency=>({CNY:'人民币',JPY:'日元',HKD:'港元',USD:'美元',EUR:'欧元',GBP:'英镑',TWD:'新台币',KRW:'韩元',SGD:'新元',THB:'泰铢'}[currency]||currency)
const money=(value,t=trip())=>{
 const code=t.region.currency
 const number=Number(value).toLocaleString('zh-CN',{maximumFractionDigits:Book.digits(code)})
 return code==='CNY'?number+' 元人民币':number+' '+unit(code)
}
const when=(date,shift=0)=>new Date(Date.parse(date+'T12:00:00Z')+shift*864e5)
const dayKey=date=>date.toISOString().slice(0,10)
const {wall,instant}=Book
const today=(region=db?.region||Book.japan)=>dayKey(wall(region))
function selectField(title,key,rows,value){
 return `<label>${title}<select name="${key}">${rows.map(([id,name])=>`<option value="${escapeText(id)}" ${value===id?'selected':''}>${escapeText(name)}</option>`).join('')}</select></label>`
}

function currencyField(currency,locked=false,caption='收款币种'){
 if(locked)return `<label>${caption}<input name="currency" type="hidden" value="${currency}"><span class="locked-currency">${unit(currency)} · ${currency}</span></label>`
 const names=new Intl.DisplayNames('zh-CN',{type:'currency'})
 const currencies=Book.currencies.map(code=>[code,code+' · '+(code==='CNY'?'人民币':names.of(code))])
 return selectField(caption,'currency',currencies,currency)
}
function regionFields(region){
 const zones=[...new Set([region.zone,...Book.zones])].map(zone=>[zone,zone])
 const presets=Book.places.filter(p=>p.zone==='Asia/Tokyo'||p.city===region.city)
 return `<div class="two">${selectField('常用城市','preset',[...presets.map(r=>[r.city,r.city]),['','手动输入']],region.city)}${field('服务城市','city',region.city,'text','required maxlength="32" placeholder="手动输入城市"')}</div>
 <input type="hidden" name="map" value="${region.map}">
 <details class="optional"><summary>时区和回程卡语言</summary><div class="fields">
 ${selectField('当地时区','zone',zones,region.zone)}
 ${selectField('回程卡语言','lang',[['ja','日语'],['zh','中文'],['en','英语']],region.lang)}</div></details>`
}

function regionFrom(fields){
 const {city,zone,currency,map,lang}=fields
 return {city,zone,currency,map,lang}
}
function wireRegion(){
 const fields=sheet.querySelector('form').elements
 function refresh(){
  const region=regionFrom(Object.fromEntries(new FormData(sheet.querySelector('form'))))
  if(get('#regionTitle'))get('#regionTitle').textContent=region.city+' · '+(region.zone==='Asia/Tokyo'?'日本时间':region.zone)
 }
 fields.preset.onchange=()=>{
  const r=Book.places.find(item=>item.city===fields.preset.value)
  if(r){
   for(const key of ['city','zone','map'])fields[key].value=r[key]
  }else{fields.city.value='';fields.city.focus()}
  refresh()
 }
 fields.city.oninput=()=>{fields.preset.value='';refresh()}
 fields.city.onchange=()=>{
  const match=Book.places.find(r=>r.city===fields.city.value.trim())
  if(match&&[...fields.preset.options].some(option=>option.value===match.city)){fields.preset.value=match.city;fields.preset.onchange()}
 }
 fields.zone.onchange=refresh
 refresh()
}
const weekdays='日一二三四五六'
const dayLabel=date=>`${Number(date.slice(5,7))}月${Number(date.slice(8))}日  周${weekdays[when(date).getUTCDay()]}`
const getId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6)

function initial(){return Book.blank()}
const isDemo=id=>['sample','free','rest','course','lib'].includes(id)

const allowed=rows=>Book.visible(rows,!!account)
function signInForHistory(kind='trips',finished=false){
 const item=kind==='bills'?'账单':'行程'
 const message=finished?'辛苦啦，这一程收好了。':'想回看之前的'+item+'吗？'
 const detail=hosted?'登录后，可以慢慢翻看走过的路线和每一笔账。':'请在独立账号版登录后查看历史记录。'
 const local=localStorageAvailable()?'访客记录仍在这台设备上。登录后，可在「我的」里选择导入。':''
 modal('历史'+item,`<section class="history-note">
 <div class="soft-lock">${icon('heart',26)}</div><h3>${message}</h3><p>${detail}</p>
 ${local?`<p class="meta">${local}</p>`:''}
 ${hosted?`<div class="pair">${btn('historyLogin:'+kind,'登录查看','primary')}${btn('historyRegister:'+kind,'注册账号','plain')}</div>`:''}
 ${btn('close','稍后再说','text wide')}</section>`)
}
function guestGuard(kind){
 return btn('locked:'+kind,'<span>'+(kind==='bills'?'历史账单':'历史行程')+'</span>','text archive-lock','lock')
}
function offerImport(){
 return account&&localStorageAvailable()?`<div class="welcome-import">${btn('move','从本机访客导入','text','book')}</div>`:''
}

function startPage(){
 const now=Date.now()
 const rows=db.trips.filter(t=>!isDemo(t.id))
 const upcoming=Book.list(rows,{mode:'upcoming'},now)
 // 先看还在进行或接下来要见面的那一单。今天已过约定时段的行程仍能继续记账。
 const next=upcoming.find(t=>instant(t.date,end(t),t.region)>now)||upcoming.at(-1)
 if(next){
  db.id=next.id
  return 'walk'
 }
 if(account&&rows.length)return 'trips'
 return allowed(db.blocks).some(b=>!isDemo(b.id))?'plan':'welcome'
}
function welcome(){
 const showImport=account&&localStorageAvailable()
 return `<section class="arrival" aria-label="开始使用">
  <div class="welcome-art ${db.region.zone==='Asia/Tokyo'?'tokyo-day':''}">
   <span class="icon-text">${icon('sun',18)}${dayLabel(today())}${db.region.zone==='Asia/Tokyo'?' · 日本时间':''}</span>
   <h1>今天想做点什么？</h1>
  </div>
  <div class="welcome-body">
   ${welcomeAction('startTrip','route','我接到客人了','先记时间和定金，碰面地点可后补')}
   ${welcomeAction('posterStart','cal','我想发可约卡','选几个空档，生成图片和配文')}
   ${welcomeAction('replyStart','chat','有人问我档期','选好时间和报价，复制回复给客人')}
   <div class="home-links">${btn('favorites','<span>收藏地点</span>','text','heart')}${account?btn('list','<span>历史行程</span>','text','book'):guestGuard('trips')}</div>
  </div>
 </section>
 ${showImport?`<div class="welcome-import">${btn('move','导入这台设备上的访客记录','text','book')}</div>`:''}`
}

let page='walk',day,toastId
function trip(){
 if(!db||page==='welcome')return
 const t=db.trips.find(item=>item.id===db.id&&(page!=='plan'||!isDemo(item.id)))
 if(t&&(account||!Book.isPast(t)))return t
 return allowed(db.trips).find(item=>!isDemo(item.id))
}
function tell(text){
 const box=get('#notice')
 box.textContent=text
 clearTimeout(toastId);toastId=setTimeout(()=>box.textContent='',3200)
}
const extTime=t=>t.extras.reduce((sum,line)=>sum+line.minutes,0)
const end=t=>t.end+extTime(t)
const extCost=t=>t.extras.reduce((sum,line)=>sum+line.money,0)
const spent=(t,own)=>t.expenses.reduce((sum,line)=>sum+(line.own===own?line.money:0),0)
const due=t=>Book.totals(t).due
const range=t=>time(t.start)+' – '+time(end(t))
function events(date,exclude=''){
 return allowed([...db.blocks,...db.trips]).filter(entry=>!entry.cancelled&&entry.date===date&&entry.id!==exclude&&!isDemo(entry.id)).sort((a,b)=>a.start-b.start)
}
const occupiedFrom=entry=>Math.max(0,entry.start-(entry.buffer||0))
const occupiedTo=entry=>entry.extras?end(entry):entry.end

const demoId=isDemo
function conflict(date,start,finish,exclude,region=db.region){
 const from=instant(date,start,region),until=instant(date,finish,region)
 return allowed([...db.blocks,...db.trips]).find(entry=>{
  if(entry.cancelled)return false
  if(!demoId(exclude)&&demoId(entry.id))return false
  if(exclude===entry.id||Math.abs(when(entry.date)-when(date))>2*864e5)return false
  return from<instant(entry.date,occupiedTo(entry),entry.region)&&until>instant(entry.date,occupiedFrom(entry),entry.region)
 })
}
function later(t){
 const finish=instant(t.date,end(t),t.region)
 const next=allowed([...db.blocks,...db.trips]).filter(row=>!row.cancelled&&(demoId(t.id)||!demoId(row.id))&&row.id!==t.id&&Math.abs(when(row.date)-when(t.date))<=2*864e5).map(row=>{
  const start=instant(row.date,occupiedFrom(row),row.region)
  return {...row,gap:(start-finish)/60000}
 }).filter(row=>row.gap>=0&&row.gap<1440-end(t)).sort((a,b)=>a.gap-b.gap)[0]
 return next
}
const emptyTime=t=>later(t)?end(t)+later(t).gap:1439



const archiveState=()=>({trips:{mode:'all',query:'',month:''},bills:{mode:'all',query:'',month:''}})
let filters=archiveState()
let lastDay=''
function checkDay(){
 if(!db||document.hidden||sheet.open)return
 if(lastDay===today()){
  const phase=get('#tripPhase')
  if(phase&&trip())phase.textContent=Book.tripPhase(trip())
  return
 }
 if(day===lastDay)day=today()
 if(page==='walk'||(!account&&page==='bill'))page=startPage()
 render()
}
function render(){
 lastDay=today()
 const t=trip()
 if(!t&&(page==='walk'||page==='bill'))page=page==='walk'?'welcome':'bills'
 const first=page==='welcome'
 const sections=[['walk','行程','route'],['plan','档期','cal'],['bills','账单','bill']]
 const current=page==='bill'?'bills':page==='plan'||page==='bills'?page:'walk'
 get('#tabs').innerHTML=sections.map(([key,title,img])=>btn('tab:'+key,title,'',img,key===current?'aria-current="page"':'')).join('')
 const history=(first||page==='trips'||page==='bills'||!t)?btn('region',escapeText(db.region.city),'citybutton','pin'):btn('list','全部行程','','book')
 get('#role').innerHTML=history+btn(hosted&&!account?'login':'account',account?'我的':hosted?'登录':'设置','account',account||!hosted?'tune':'lock')
 get('#main').classList.toggle('welcome-page',first)
 if(page==='trips'||page==='bills')archive(page)
 else get('#main').innerHTML=first?welcome():page==='plan'?plan():t.cancelled?cancelledView(t):page==='walk'?walk(t):billView(t)
 status()
}
function billView(t){
 return `<div class="detailbar row">${btn('tab:bills','全部账单','text','bill')}${btn('open:'+t.id,'查看行程','text','route')}</div>`+bill(t)
}
function archive(kind){
 const bills=kind==='bills'
 const state=filters[kind]
 const all=Book.list(allowed(db.trips))
 const title=bills?'我的账单':'全部行程'
 const heading=`<div class="greet"><h1>${title}</h1>${bills?btn('monthly','收入月报','secondary','bill'):all.length?btn('startTrip','新建行程','primary','plus'):''}</div>`
 // 访客仍需登录才能查看历史。只提供尚未处理的定金任务，不展开已归档的手帖。
 const todo=!account&&bills?db.trips.filter(t=>t.cancelDeposit?.pending&&!isDemo(t.id)):[]
 const deposits=todo.length?`<section class="card"><h2>取消后待处理的定金</h2>${todo.map(t=>
  `<button type="button" class="record" data-do="cancelDeposit:${t.id}">
   <span class="record-info"><strong>${escapeText(t.title)}</strong><span class="meta">${t.date} · ${money(pending(t),t)}</span></span>
   <span class="tag amber">处理定金</span></button>`).join('')}</section>`:''
 if(!all.length){
  if(deposits){get('#main').innerHTML=heading+deposits+guestGuard(kind);return}
  if(!account&&bills&&db.trips.some(t=>t.cancelDeposit&&!isDemo(t.id))){
   get('#main').innerHTML=`${heading}<section class="card no-records">${icon('check',32)}
    <h2>取消后的定金已记录</h2><p>记录保存在此浏览器。登录后从「我的」导入，就能查看历史账单和收入月报。</p>
    ${guestGuard(kind)}</section>`
   return
  }
  get('#main').innerHTML=`${heading}<section class="card no-records">${icon(bills?'bill':'route',32)}<h2>${bills?'还没有账单':'还没有行程'}</h2><p>${bills?'每段行程都有一张账单，服务费和定金可以稍后记。':'约好时间和地点后，就可以在这里记下行程。'}</p>${btn('startTrip','新建行程','primary','plus')}<div>${account?offerImport():guestGuard(kind)}</div></section>`
  return
 }
 const modes=bills?[['all','全部'],['due','待处理'],['paid','已结清'],['past','历史账单']]:[['all','全部'],['upcoming','待出行'],['past','历史行程']]
 if(!bills&&all.some(t=>t.cancelled))modes.push(['cancelled','已取消'])
 const months=[...new Set(all.map(row=>row.date.slice(0,7)))]
 if(!months.includes(state.month))state.month=''
 get('#main').innerHTML=`${heading}${bills?deposits:depositReminder()}
 <section class="archive card"><div class="archive-filters" aria-label="筛选${title}">${modes.map(([id,name])=>btn('filter:'+id,'<span>'+name+'</span>','filter',!account&&id==='past'?'lock':'',`aria-pressed="${state.mode===id}"`)).join('')}</div>
 <div class="archive-find"><input type="search" id="query" aria-label="搜索行程" placeholder="搜名称、地点或城市" maxlength="80" value="${escapeText(state.query)}">
 <select id="month" aria-label="按月筛选"><option value="">全部月份</option>${months.map(month=>`<option value="${month}" ${month===state.month?'selected':''}>${month}</option>`).join('')}</select></div>
 <div id="matches" aria-live="polite"></div></section>`
 const draw=()=>{
  const rows=Book.list(allowed(all),state)
  let month=''
  const records=rows.map(t=>{
   const group=t.date.slice(0,7)
   const caption=month===group?'':`<h2 class="month-title">${group.slice(0,4)} 年 ${Number(group.slice(5))} 月</h2>`
   month=group
   if(t.cancelled){
    const result=t.cancelDeposit
    const detail=result?.pending?'待处理定金 '+money(pending(t),t):result?.retained?'保留定金 '+money(result.retained,t):
     result?.returned?'取消后退还 '+money(result.returned,t):t.deposit.returned?'已退定金 '+money(t.deposit.returned,t):'保留原记录'
    return caption+`<button class="record" data-do="${bills?'invoice':'open'}:${t.id}">
    <span class="record-info"><strong>${escapeText(t.title)}</strong><span class="sub">${dayLabel(t.date)} · ${time(t.start)}</span>
    <span class="meta">${detail}</span></span>
    <span class="tag${result?.pending?' amber':''}">${result?.pending?'已取消 · 待处理':'已取消'}</span><span class="arrow" aria-hidden="true">›</span></button>`
   }
   const count=tasks(t).filter(row=>!row.done).length
   const pendingDeposit=pending(t)>0
   const amount=due(t)
   const collected=Book.state(t)
   const label={deposit:'定金待处理',price:t.billing==='hourly'?'待填时薪':'待填服务费',duration:'待确认时长',collect:'待收 '+money(amount,t),refund:'待退 '+money(Math.abs(amount),t),paid:'已结清'}[collected]
   const status=t.done?'已结束':Book.isPast(t)?'未标记结束':t.date===today(t.region)?'今天':'待出行'
   const extra=pendingDeposit?'定金待处理':count?`${count} 件待办`:''
   const date=dayLabel(t.date)+' · '+time(t.start)
   let detail=status
   if(bills&&!t.pricePending)detail='服务费 '+money(Book.totals(t).fee,t)
   if(bills&&t.pricePending){
    detail=collected==='duration'?rateLabel(t):escapeText(t.kind)
    if(pendingDeposit)detail=pendingPriceLabel(t)
   }
   return caption+`<button class="record" data-do="${bills?'invoice':'open'}:${t.id}">
    <span class="record-info"><strong>${escapeText(t.title)}</strong><span class="sub">${date}</span><span class="meta">${escapeText(t.region.city)} · ${detail}</span></span>
    <span class="record-status">${bills?`<span class="tag ${collected==='paid'?'':'amber'}">${label}</span>${pendingDeposit?`<span class="meta">${money(pending(t),t)}</span>`:''}`:`<span class="tag ${extra?'amber':''}">${extra||'看行程'}</span>`}</span><span class="arrow" aria-hidden="true">›</span></button>`
  }).join('')
  get('#matches').innerHTML=records||`<div class="nothing"><p>${state.query||state.month?'没有符合条件的记录':state.mode==='past'?'已结束或日期已过的记录会显示在这里。':state.mode==='due'?'暂时没有需要处理的账单。':state.mode==='upcoming'?'暂时没有待出行的安排。':'暂无已结清的账单。'}</p>${btn('clearFilter','查看全部','text')}</div>`
 }
 get('#query').oninput=event=>{state.query=event.target.value;draw()}
 get('#month').onchange=event=>{state.month=event.target.value;draw()}
 draw()
}

function hero(t){
 const date=(t.date.slice(0,4)!==today(t.region).slice(0,4)?t.date.slice(0,4)+'年':'')+dayLabel(t.date)
 return `<section class="hero ${t.region.zone==='Asia/Tokyo'?'japan':''}"><div class="hero-info"><div class="date">${icon('sun',17)} ${escapeText(t.region.city)} · ${date}</div>
 <h1>${escapeText(t.title)}</h1>
 <div class="inline"><span class="icon-text">${icon('clock',17)}${range(t)}</span><span class="icon-text">${icon('people',18)}${t.people} 人</span></div>
 <div class="tags"><span id="tripPhase">${Book.tripPhase(t)}</span><span>${escapeText(t.kind)}</span>${t.id==='sample'?'<span>示例行程</span>':''}</div></div>
 ${t.done?'':btn('editTrip','编辑','edit-hero','edit')}</section>`
}
function cancelledView(t){
 const row=(name,amount)=>`<div class="ledger"><span>${escapeText(name)}</span><strong>${money(amount,t)}</strong></div>`
 const {deposit,expenses,cancelDeposit:result}=t
 const fee=Book.totals(t).fee
 const logs=deposit.log.map(entry=>{
  const at=wall(t.region,entry.at)
  return row(dayKey(at)+' '+time(at.getUTCHours()*60+at.getUTCMinutes())+' · '+(entry.mode==='returned'?'退还定金':'抵扣服务费'),entry.amount)
 }).join('')
 const outcome=!result?'':result.pending?
  `<section class="card cancel-outcome owed"><h2>待处理定金 ${money(pending(t),t)}</h2>
  <p class="sub">档期已释放。协商好后再记录，暂不计入收入。</p>${btn('cancelDeposit:'+t.id,'处理定金','primary wide')}</section>`:
  `<section class="card cancel-outcome"><div class="row"><h2>取消后的定金</h2><span class="meta">${dayKey(wall(t.region,result.at))} 记录</span></div>
  ${row('本次退还',result.returned)}${row('按约定保留',result.retained)}
  <p class="sub">${result.retained?'保留金额单列在 '+t.date.slice(0,7)+' 的收入月报里。':'已退还剩余定金，没有新增收入。'}</p></section>`
 return `<div class="detailbar row">${btn('list','全部行程','text','route')}${btn('tab:bills','全部账单','text','bill')}</div>
 ${hero(t)}${outcome}
 <div class="layout accounts"><section class="card"><h2>取消前的账目</h2><p class="sub">档期已释放，以下仅供核对。原报价不计入月报收入，取消不会自动收退款。</p>
 ${fee===null?'':row('原服务费（含延长）',fee)}
 ${t.billing==='hourly'&&t.hourlyRate!=null?row('原时薪',t.hourlyRate):''}
 ${row('普通收款',t.paid)}${row('收到定金',deposit.amount)}${logs}
 ${expenses.map(e=>row((e.own?'个人花费':'垫付')+' · '+e.label,e.money)).join('')}
 </section><section class="card"><h2>原行程</h2><p class="sub">${t.stops.map(s=>escapeText(s.title)).join(' → ')}</p>
 ${t.wish||t.note?`<p class="tip">${escapeText([t.wish,t.note].filter(Boolean).join('\n'))}</p>`:''}
 ${btn('schedule','查看当天档期','secondary wide','cal')}</section></div>`
}

function cancelTrip(t,fromEditor=false){
 if(t.done)return
 const {advanced,pending:balance}=Book.totals(t)
 const payments=[t.paid&&'普通收款 '+money(t.paid,t),t.deposit.applied&&'已抵定金 '+money(t.deposit.applied,t),advanced&&'垫付 '+money(advanced,t)].filter(Boolean)
 const review=payments.length?`<p class="tip amber">${payments.join(' · ')}。如有退款或报销，请先在本单账单里核对。</p>
  <label class="check"><input type="checkbox" required>已核对以上款项</label>`:''
 const note=account?'原行程和账目会保留。':'原账留在本机，登录并确认导入后可回看。'
 form('取消这次行程？',`<p>${escapeText(t.title)} · ${dayLabel(t.date)} ${range(t)}</p>
  <p class="sub">取消后立即释放档期。${note}不会自动退款或通知客人。</p>
  ${balance?QuickBill.cancelFields(t):''}${review}
  ${fromEditor&&!balance?activeTripButton(t,'deleteMistake','录错了？删除误录','text'):''}`,'取消并保留账目',data=>{
   if(t!==trip()||t.done||pending(t)!==balance)return '行程已变化，请重新打开核对。'
   if(!account&&!storageOk)return '本机暂时无法保存，未取消行程。请先备份。'
   if(balance){
    try{t.cancelDeposit=QuickBill.decision(t,data)}catch(error){return error.message}
   }
   t.cancelled=true
   t.done=true
   db.id=''
   filters=archiveState()
   day=t.date
   page='plan'
   const message=t.cancelDeposit?.pending?'已释放档期，定金稍后到「账单」处理':'已取消，档期已释放，账目已保留'
   changed(message,true,'trip')
   if(!account&&!storageOk){
    delete t.cancelled
    delete t.cancelDeposit
    t.done=false
    db.id=t.id
    page='walk'
    render()
    tell('取消未保存，已保留原行程。请检查本机存储。')
   }
  },btn('close','先不取消','plain'))
 if(balance)QuickBill.wireCancel(t)
}
function resolveCancelledDeposit(t){
 if(!t?.cancelled||!t.cancelDeposit?.pending)return
 const previous=t.cancelDeposit
 form('处理取消后的定金',`<p>${escapeText(t.title)} · ${t.date}</p>${QuickBill.cancelFields(t)}
  <p class="meta">保留金额计入原行程月份的收入。取消前的收支记录不会更改。</p>`,'确认记录',data=>{
   if(!db.trips.includes(t)||!t.cancelled||t.cancelDeposit!==previous)return '记录已变化，请重新打开核对。'
   if(!account&&!storageOk)return '本机暂时无法保存，请先备份。'
   try{t.cancelDeposit=QuickBill.decision(t,data)}catch(error){return error.message}
   changed('已记录，退还 '+money(t.cancelDeposit.returned,t)+'，保留 '+money(t.cancelDeposit.retained,t),false,'bill')
   if(!account&&!storageOk){
    t.cancelDeposit=previous
    render()
    tell('本次未保存，定金仍待处理。请先备份。')
   }
  },btn('close','稍后处理','plain'))
 QuickBill.wireCancel(t)
}
const tasks=t=>t.tasks||[]
// 旧手帖以第一站作为碰面点，保留这个位置，避免把第一站路线误认为集合地点。
const pendingPlace='碰面地点待定'
const needsMeeting=t=>t.stops[0].title===pendingPlace

function meetPlace(t){
 return t.stops[0].title.replace(/集合$/,'').trim()||t.stops[0].title
}


async function copyPlace(place){
 try{
  if(navigator.clipboard?.writeText){
   await navigator.clipboard.writeText(place)
   tell('地点已复制')
   return
  }
 }catch{}
 const previous=sheet.open
 const area=document.createElement('textarea')
 area.value=place
 area.readOnly=true
 area.style.cssText='position:fixed;top:0;left:0;opacity:0;width:1px;height:1px'
 ;(previous?sheet:document.body).append(area)
 area.select()
 area.setSelectionRange(0,place.length)
 let ok=false
 try{ok=document.execCommand('copy')}catch{}
 area.remove()
 if(ok){
  if(previous){
   const button=get('[data-do=returnAddress]')
   if(button)button.textContent='地址已复制'
  }else tell('地点已复制')
 }else{
  if(previous){
   const target=get('#addressText')
   if(target){target.hidden=false;target.select()}
  }else{
   modal('长按复制地点',`<textarea id="placeCopy" readonly rows="2">${escapeText(place)}</textarea>`)
   get('#placeCopy').select()
  }
 }
}

function placeTools(t,i,favorites){
 const title=i===0?meetPlace(t):t.stops[i].title
 const key=Book.favoriteKey({title,city:t.region.city})
 const saved=favorites?favorites.has(key):db.favorites.some(item=>Book.favoriteKey(item)===key)
 return `<div class="place-tools">
  ${btn('placeMap:'+i,'地图','text','map')}
  ${btn('copyPlace:'+i,i?'复制':'复制地点','text','copy',`aria-label="复制地点${escapeText(title)}"`)}
  ${btn('savePlace:'+i,saved?'已收藏':'收藏','text'+(saved?' kept':''),'heart')}
 </div>`
}
function meeting(t){
 if(needsMeeting(t))return `<section class="card meet"><div class="row"><h2>${icon('pin',21)}${time(t.start)} 碰面</h2><span class="tag amber">地点待定</span></div>
 <p class="sub">时间已留好。和客人约好地点后，再补上出口或酒店名。</p>
 <div class="pair">${activeTripButton(t,'meeting','补碰面地点','primary','pin')}${btn('share','客人行程单','plain','copy')}</div></section>`
 const point=t.stops[0]
 const detail=point.text&&point.text!=='集合地点'?point.text:''
 return `<section class="card meet"><div class="row"><h2>${icon('pin',21)}${time(t.start)} 碰面</h2>${activeTripButton(t,'meeting','修改','text','edit')}</div>
 <div class="fit"><h3>${escapeText(meetPlace(t))}</h3>${detail?`<p class="sub">${escapeText(detail)}</p>`:''}</div>
 ${t.look?`<p class="sub look">${escapeText(t.look)}</p>`:''}
 ${placeTools(t,0)}
 <div class="pair">${btn('meetText','碰面信息','primary','chat')}${btn('share','客人行程单','plain','copy')}</div></section>`
}
function errands(t){
 const list=tasks(t)
 if(!t.note&&!t.wish&&!list.length)return `<section class="card wishes memo simple-memo"><div class="row"><h2>${icon('heart',21)}记在心上</h2>${btn('preference','记偏好','text','edit')}</div><p class="sub">饮食忌口、想去的店，只有自己看得到。</p></section>`
 return `<section class="card wishes memo"><div class="row"><h2>${icon('heart',21)}记在心上</h2>${btn('preference','编辑','text','edit')}</div>
 ${t.wish?`<p>${escapeText(t.wish)}</p>`:'<div class="sub">记下偏好，下次就不用再问一遍。</div>'}
 ${t.note?`<div class="memo-note">${escapeText(t.note)}</div>`:''}
 <div class="tasklist">${list.map((task,index)=>`<div class="taskrow"><label class="check"><input type="checkbox" data-task="${index}" ${task.done?'checked':''}><span>${escapeText(task.text)}</span></label>${glyph('task:'+index,'more','修改待办'+(index+1))}</div>`).join('')}</div>
 <div class="row" style="margin-top:8px"><span class="only">${icon('lock',14)}仅自己可见</span>${btn('task','加待办','text','plus')}</div></section>`
}
function routeSection(t){
 const {total,visited,next}=Book.routeProgress(t)
 const favorites=new Set(db.favorites.map(Book.favoriteKey))
 const stops=t.stops.slice(1).map((stop,index)=>{
   const i=index+1
   const active=!t.done&&i===next
   const marked=stop.skip?'<span class="tag amber">备选</span>':active?'<span class="tag">下一站</span>':''
   const marker=stop.done?icon('check'):stop.rest?icon('cup'):two(i)
   const toggle=t.done||stop.skip?`<span class="marker">${marker}</span>`:
    btn('visited:'+i,marker,'marker','',`aria-pressed="${!!stop.done}" aria-label="${stop.done?'撤销到过':'标记到过'}${escapeText(stop.title)}"`)
   return `<li class="stop ${stop.done?'visited':''} ${active?'next-stop':''}">${toggle}<div class="where"><div class="row"><div class="fit"><h3>${escapeText(stop.title)}${marked}</h3>${stop.text?`<p>${escapeText(stop.text)}</p>`:''}</div>${t.done?'':glyph('stop:'+i,'more','调整'+stop.title)}</div>${placeTools(t,i,favorites)}</div></li>`
 }).join('')
 return `<section class="card route-card"><div class="row"><h2>${icon('route',22)}${t.done?'这次的路线':'行程路线'}</h2><div class="route-actions">${btn('favorites','收藏夹','text','heart')}${t.done?btn('share','行程单','text','copy'):btn('addStop','加地点','text','plus')}</div></div>
 ${total&&!t.done?`<div class="route-count"><progress max="${total}" value="${visited}" aria-label="路线进度"></progress>已到 ${visited} / ${total} 站</div><p class="meta">点序号标记到过，再点可撤销。仅自己可见。</p>`:''}
 ${stops?`<ol class="timeline">${stops}</ol>`:`<p class="sub">${t.done?'这次只安排了碰面地点。':'还没有排路线，临时想去的地方也能加。'}</p>`}
 <div class="actionbar">${stops?btn('places','挑几个地点发给客人','text','map'):'<span></span>'}${t.done?btn('resume','恢复行程','text'):activeTripButton(t,'finish','结束行程','text')}</div></section>`
}
function walkSummary(t){
 const {total,next}=Book.routeProgress(t)
 const left=tasks(t).filter(task=>!task.done).length
 const label=next>0?t.stops[next].title:total?'已走完计划路线':'添加想去的地方'
 return `<div class="walk-summary">
  ${btn(total?'jumpRoute':'addStop',`<span class="ahead-label">${next>0?'下一站':'路线'}</span><strong>${escapeText(label)}</strong> <span aria-hidden="true">›</span>`,'ahead','route')}
  ${btn(left?'jumpTasks':'task',left?left+' 件待办':'记待办','todo-link',left?'check':'plus')}
 </div>`
}
function privateCard(t){
 const after=later(t)
 if(!t.done&&!after)return `<section class="card private simple-private"><div class="row">${btn('safety','给朋友报个平安','text','heart')}${btn('personal','预留时间','text','plus')}</div></section>`
 if(t.done)return `<section class="card private"><div class="row"><h2>${icon('heart')}给朋友报个平安</h2>${btn('safety','准备消息','text','chat')}</div><p class="sub">工作结束，给刚才联系过的人回个信。</p></section>`
 return `<section class="card private"><div class="row"><h2>${icon('leaf',21)}自己的安排</h2>${btn('schedule','看档期','text')}</div>
 ${after?`<div class="entry"><div class="marker">${icon('book',21)}</div><div class="fit"><h3>${escapeText(after.region.city)} ${time(after.start)}　${escapeText(after.title)}</h3><p class="sub">${after.buffer?time(occupiedFrom(after))+' 前出发，留 '+after.buffer+' 分钟通勤和休息':'与这次行程间隔 '+after.gap+' 分钟'}</p></div>${after.buffer!==undefined?glyph('block:'+after.id,'edit','修改自己的安排'):''}</div>`:''}
 <div class="actionbar">${btn('safety','给朋友报个平安','text','heart')}${after?'':btn('personal','预留时间','text','plus')}</div></section>`
}
function walk(t){
 const actions=`<section class="shortcuts" aria-label="随手用">${btn('tab:bill','本单账单','tool','book')}${btn('quickBill','记一笔','tool','bill')}${btn('return','回程卡','tool','train')}${t.done?btn('task','记待办','tool','edit'):btn('startTrip','新建行程','tool','plus')}</section>`
 const endCard=`<section class="card"><div class="row"><h2>${icon('sun')}辛苦了</h2>${btn('tab:bill','看账单','text','bill')}</div>${depositNote(t)}<p class="sub">${tasks(t).some(task=>!task.done)?'还有答应客人的事，已经留在待办里。':'把还想逛的店或回程信息留给客人吧。'}</p></section>`
 const reuse=account&&Book.isPast(t)&&!isDemo(t.id)?btn('reuse',t.stops.slice(1).some(s=>!s.skip)?'用这条路线新建行程':'按这单的设置新建行程','secondary wide reuse-trip','copy'):''
 return `<div class="trip-cover">${hero(t)}${t.done?'':walkSummary(t)}</div>${reuse}${actions}${depositReminder(t.done?t.id:'')}<div class="layout itinerary">${t.done?endCard:meeting(t)}${errands(t)}${routeSection(t)}${privateCard(t)}</div>`
}
function meetingEditor(t,draft){
 if(t.done)return
 const waiting=needsMeeting(t)
 const clear=waiting?'':'<button type="button" class="plain" id="clearMeeting">清空碰面信息</button>'
 form('碰面细节',
 field('碰面地点','place',draft?.place??(waiting?'':meetPlace(t)),'text','required maxlength="65" placeholder="车站出口或酒店名"')+
 favoritePicker('meet')+
 field('具体在哪儿','detail',draft?.detail??(t.stops[0].text==='集合地点'?'':t.stops[0].text),'text','maxlength="100" placeholder="检票口名称、出口编号或附近招牌"')+
 field('怎么认出我（可选）','look',draft?.look??t.look,'text','maxlength="80" placeholder="衣服颜色、背包或手里拿的东西"')+
 '<div class="tip">这些内容会出现在碰面信息里，发之前可以再改。</div>','保存',data=>{
   if(t!==trip()||t.done)return '行程已变化，请重新打开核对。'
   if(!data.place||data.place===pendingPlace)return '请填写碰面地点。'
   t.stops[0].title=data.place;t.stops[0].text=data.detail;t.look=data.look
   changed('碰面信息已更新',false,'trip')
 },clear)
 wireFavoritePicker('place','meet')
 if(!waiting)get('#clearMeeting').onclick=()=>{
  const draft=Object.fromEntries(new FormData(sheet.querySelector('form')))
  confirmClearMeeting(t,draft)
 }
}
function confirmClearMeeting(t,draft){
 if(t.done||needsMeeting(t))return
 const point=t.stops[0]
 // 旧单没有标记名称来源。同名时由本人确认是否一起改名，保留其他自填名称。
 const fallback=(t.region.city+'陪同').slice(0,26)
 const same=t.title!==fallback&&[point.title,meetPlace(t)].some(name=>name.slice(0,26)===t.title)
 const title=same?`<label class="check"><input type="checkbox" name="rename" checked><span>行程名称也从「${escapeText(t.title)}」改为「${escapeText(fallback)}」</span></label>`:''
 form('清空碰面信息？',`<p>将清空碰面地点「${escapeText(meetPlace(t))}」和出口、穿着等信息。地点改为待定，稍后可以再补。</p>
  <p class="sub">档期照常保留，路线、收藏和账目不变。</p>${title}`,'确认清空',data=>{
   if(t!==trip()||t.done||needsMeeting(t))return '行程已变化，请重新打开核对。'
   if(!account&&!storageOk)return '本机暂时无法保存，未清空碰面信息。请先备份。'
   const previous={title:t.title,look:t.look,place:point.title,detail:point.text}
   point.title=pendingPlace
   point.text=''
   t.look=''
   if(same&&data.rename)t.title=fallback
   changed('碰面地点已改为待定，档期已保留',false,'trip')
   if(!account&&!storageOk){
    t.title=previous.title;t.look=previous.look
    point.title=previous.place;point.text=previous.detail
    render()
    tell('清空未保存，原碰面信息已保留。请先备份。')
   }
  },'<button type="button" class="plain" id="backMeeting">返回修改</button>')
 get('#backMeeting').onclick=()=>meetingEditor(t,draft)
}
function meetText(t){
 if(needsMeeting(t))return meetingEditor(t)
 const point=t.stops[0]
 const lines=[`你好${db.profile.name?'，我是'+db.profile.name:''}。${dayLabel(t.date)} ${time(t.start)}（${t.region.city}当地时间），我们在${meetPlace(t)}见。`]
 if(point.text&&point.text!=='集合地点')lines.push(point.text)
 if(t.look)lines.push(t.look)
 lines.push('','要是没找到，先在方便等的地方停一下，发我一张附近招牌的照片，咱们一起对位置。')
 copyPreview('碰面信息',lines.join('\n'),'<div class="pair smallpair">'+activeTripButton(t,'meeting','补充出口或穿着','secondary','edit')+'</div>')
}
function taskEditor(t,index){
 const item=tasks(t)[index]
 const hint=escapeText(CardOptions.serviceHints(t.kind).task)
 form(item?'修改待办':'答应客人的事',field('要记得做什么','text',item?.text,'text',`required maxlength="100" placeholder="${hint}"`)+
 '<p class="sub">行程结束也会保留，办好了再勾掉。</p>','保存',data=>{
   if(!data.text)return '写下想记住的事。'
   if(!t.tasks)t.tasks=[]
   if(item)item.text=data.text
   else t.tasks.push({text:data.text,done:false})
   changed('记好了',false,'trip')
 },item?btn('dropTask:'+index,'删除','plain'):'')
}
function pickPlaces(t){
 const options=t.stops.map((place,i)=>!i&&needsMeeting(t)?'':`<label class="check"><input type="checkbox" value="${i}" name="place" ${i&&!place.rest&&!place.done?'checked':''}>${escapeText(place.title)}</label>`).join('')
 if(!options){modal('还没填地点',`<p>约好碰面地点或加好路线后，就可以挑给客人了。</p>${btn('meeting','补碰面地点','primary wide','pin')}`);return}
 form('挑地点给客人',`<p class="sub">选好后可以编辑地名、出口和备注。</p><div class="choices">${options}</div>${box('顺便捎句话（可选）','message','把这几个地方留给你，喜欢哪家就去看看。回去路上注意安全！')}`,'预览文案',data=>{
  const picks=Array.from(sheet.querySelectorAll('input[type=checkbox]:checked')).map(input=>t.stops[Number(input.value)])
  if(!picks.length)return '至少选一个地点。'
  const text=picks.map(place=>[place===t.stops[0]?meetPlace(t):place.title,place.text&&place.text!=='集合地点'?place.text:''].filter(Boolean).join(' · '))
  if(data.message)text.push(data.message)
  copyPreview('给客人的地点清单',text.join('\n\n'))
 })
}


// 预览、文件下载、指定位置保存和系统分享都使用同一份 PNG。
let previewUrl=''
function releasePreview(){
 FavoritePhotos.disconnect()
 if(previewUrl)URL.revokeObjectURL(previewUrl)
 previewUrl=''
}
function pictureControls(hd=false){
 const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
 const android=hd&&/Android/i.test(navigator.userAgent)
 const canPick=android&&typeof window.showSaveFilePicker==='function'
 const remember=android&&typeof window.showDirectoryPicker==='function'&&typeof CardFolder!=='undefined'
 const share=btn('sharePng',apple?'存到相册':android?'分享原图':'系统分享',apple?'primary':'secondary','share','hidden')
 const note='<p class="meta" role="status">正在生成图片…</p>'
 if(remember||canPick){
  const save=btn(remember?'folderSave':'pickPng','保存高清图','primary','download','disabled')
  const normal=btn('savePng','普通下载','text','','disabled')+btn('usePicker','恢复选择位置','text','','hidden')
  const more=remember?CardFolder.options(canPick,normal):`<div class="picture-location">${normal}</div>`
  return `<div class="picture-tools picture-android"><div class="pair">${save+share}</div>${note+more}</div>`
 }
 const download=btn('savePng',apple?'下载文件':hd?'下载高清图':'下载 PNG',apple?'plain':'primary','download','disabled')
 const actions=`<div class="pair">${apple?share+download:download+share}</div>`
 return `<div class="picture-tools${apple?' picture-ios':android?' picture-android':''}">${apple||android?actions+note:note+actions}</div>`
}
function downloadPicture(controls,blob,filename){
 // 换背景和关弹层会释放预览地址。给浏览器独立的下载地址，留出接手文件的时间。
 const link=document.createElement('a')
 const url=URL.createObjectURL(blob)
 try{
  link.href=url;link.download=filename
  controls.append(link);link.click()
 }finally{
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
 }
}
async function writePictureFile(file,blob){
 const stream=await file.createWritable()
 try{
  await stream.write(blob)
  await stream.close()
 }catch(error){
  try{await stream.abort()}catch{}
  throw error
 }
}
async function pickPicture(pick,hint,blob,filename){
 if(pick.disabled)return
 pick.disabled=true
 let file
 try{
  // 只在点按时请求用户指定的文件。pictures 是建议的起始位置，系统可能另选目录。
  file=await window.showSaveFilePicker({
   suggestedName:filename,startIn:'pictures',
   types:[{description:'PNG 图片',accept:{'image/png':['.png']}}]
  })
  hint.textContent='正在写入图片…'
  await writePictureFile(file,blob)
  hint.textContent='已保存到所选位置，可在文件管理中查看「'+file.name+'」。'
 }catch(error){
  if(file||error?.name!=='AbortError')hint.textContent='无法保存到所选位置，请试试「普通下载」或长按下图。'
 }finally{pick.disabled=false}
}
function presentPicture(canvas,filename,feature,retry){
 const controls=sheet.querySelector('.picture-tools')
 const apple=controls.classList.contains('picture-ios')
 const android=controls.classList.contains('picture-android')
 if(apple||android)canvas.before(controls)
 filename=filename.replace(/[\\/:*?"<>|\x00-\x1f]/g,'-')
 const hint=controls.querySelector('.meta')
 const download=controls.querySelector('[data-do=savePng]')
 const pick=controls.querySelector('[data-do=pickPng]')
 const folder=android&&controls.querySelector('.card-folder')
 const share=controls.querySelector('[data-do=sharePng]')
 canvas.toBlob(blob=>{
  if(!canvas.isConnected||!sheet.open)return
  if(!blob){
   if(retry)return retry()
   hint.textContent='图片生成失败，请重新制作。';return
  }
  const preview=new Image()
  preview.className='preview-img'
  preview.alt=canvas.getAttribute('aria-label')
  if(feature==='poster'){
   // 图片解码期间就占好位置，避免下载按钮突然移动。
   preview.width=canvas.width
   preview.height=canvas.height
  }
  preview.src=previewUrl=URL.createObjectURL(blob)
  canvas.replaceWith(preview)
  if(feature==='poster')canvas.width=canvas.height=0
  const longPress=apple?'长按下图，选「保存图片」或「添加到照片」。':
   android?'长按下图，选择「下载图片」。':'长按上图，选择「保存图片」或「下载图片」。'
  hint.textContent=folder?'正在读取保存位置…':android&&pick?'确认保存位置即可，无需新建文件夹。':
   android?'相册里找不到？请查看「下载」文件夹。':longPress
  recordUse(feature)
  download.disabled=false
  download.onclick=()=>{
   try{
    downloadPicture(controls,blob,filename)
    hint.textContent=apple?'下载后到「文件」中查找。想存到「照片」，可长按下图。':
     android?'请到「下载」中找「'+filename+'」。也可长按下图下载。':
     '可在「下载内容」中查找 PNG。'
   }catch{hint.textContent='未能打开下载。'+longPress;return false}
  }
  if(pick){
   pick.disabled=false
   pick.onclick=()=>pickPicture(pick,hint,blob,filename)
  }
  const methods=android&&(folder||pick)&&typeof CardFolder!=='undefined'
  if(methods)CardFolder.bind(controls,blob,filename)
  if(!navigator.canShare||!navigator.share||typeof File!=='function')return
  // 预先准备好单张 PNG。点击时立即调起系统菜单，不附带网址、标题或配文。
  let files
  try{
   files=[new File([blob],filename,{type:'image/png'})]
   if(!navigator.canShare({files}))return
  }catch{return}
  const guide=apple?'在共享菜单选「存储图像」，也可长按下图保存。':hint.textContent
  hint.textContent=guide
  share.hidden=false
  share.onclick=async()=>{
   if(share.disabled)return
   share.disabled=true
   if(!methods)hint.textContent=guide
   try{await navigator.share({files})}
   catch(error){if(error?.name!=='AbortError')hint.textContent='当前浏览器无法分享图片。'+longPress}
   finally{share.disabled=false}
  }
 },'image/png')
}
function returnCard(){
 form('给客人的回程卡',`<p class="tip">填好目的地的当地名称，客人存一张图。没网络时也可以直接给司机或车站工作人员看。</p>
 <label>怎么回去<select name="how"><option value="train">公共交通 · 向站员问路</option><option value="taxi">打车 · 给司机看</option></select></label>`+
 selectField('卡片语言','lang',[['zh','中文'],['ja','日语'],['en','英语']],trip().region.lang)+
 field('目的地（站名或酒店名）','place','','text','required maxlength="50" placeholder="请填准确的当地名称"')+
 field('地址或出口（可选）','address','','text','maxlength="85"')+
 field('给客人的中文提示（可选）','note','','text','maxlength="80" placeholder="换乘站、出口或到站后怎么走"')+
 '<p class="meta">目的地只用于这张卡，不记进行程或账单。</p>','预览回程卡',data=>{
    if(!data.place)return '请填好目的地。'
    showReturn(data)
 })
}
function showReturn(data){
 const train=data.how==='train'
 const phrase={zh:['请问去这里应该怎么坐车？','麻烦送我到这个地址，谢谢！'],ja:['ここへ行くには、どの電車に乗ればいいですか？','この目的地までお願いします。'],en:['How do I get here by public transport?','Please take me to this address. Thank you!']}[data.lang][train?0:1]
 const guide=train?'给车站工作人员看':'给出租车司机看'
 modal('回程卡',`<canvas id="backCard" class="preview-img" width="960" role="img" aria-label="${escapeText(guide+' '+data.place+' '+data.address+' '+phrase+' '+data.note)}"></canvas>
 ${pictureControls()}
 ${btn('returnEdit','修改回程卡','text wide','edit')}
 <div class="pair">${btn('returnCopy','复制文字','text','copy')}${btn('returnAddress','复制地址','text','pin')}</div><textarea id="addressText" readonly hidden>${escapeText([data.place,data.address].filter(Boolean).join(' '))}</textarea>
 <p class="meta">可以让客人拍下卡片，或把图片发给客人。</p>`)
 const canvas=get('#backCard'),ctx=canvas.getContext('2d')
 function wrap(text,size,weight=500){
   ctx.font=weight+' '+size+'px sans-serif'
   const result=[]
   let row=''
   for(const letter of text){
     if(ctx.measureText(row+letter).width>822){result.push(row);row=''}
     row+=letter
   }
   if(row)result.push(row)
   return result
 }
 const labels=[
   [guide,38,500,'#38705d',24],
   [data.place,72,700,'#143e36',14],
   [data.address,45,500,'#345147',20],
   [phrase,55,600,'#143e36',30],
   [data.note,41,500,'#6f4b1d',12]
 ].filter(row=>row[0]).map(([text,size,bold,color,space])=>({lines:wrap(text,size,bold),size,bold,color,space}))
 canvas.height=168+labels.reduce((sum,row)=>sum+row.lines.length*row.size*1.43+row.space,0)
 ctx.fillStyle='#f3f7ed';ctx.fillRect(0,0,960,canvas.height)
 ctx.fillStyle='#17614e';ctx.fillRect(0,0,960,16)
 ctx.fillStyle='#efa539';ctx.beginPath();ctx.arc(867,94,28,0,Math.PI*2);ctx.fill()
 let offset=64
 ctx.textBaseline='top'
 for(const row of labels){
   ctx.font=row.bold+' '+row.size+'px sans-serif';ctx.fillStyle=row.color
   for(const line of row.lines){ctx.fillText(line,64,offset);offset+=row.size*1.43}
   offset+=row.space
 }
 presentPicture(canvas,'回程卡.png','returncard')
 get('[data-do=returnEdit]').onclick=()=>{
    returnCard()
    const elems=sheet.querySelector('form').elements
    for(const key of Object.keys(data))elems[key].value=data[key]
 }
 get('[data-do=returnAddress]').onclick=()=>copyPlace([data.place,data.address].filter(Boolean).join(' '))
 get('[data-do=returnCopy]').onclick=()=>copyPreview('回程信息',[guide,data.place,data.address,phrase,data.note].filter(Boolean).join('\n'))
}
function safety(t){
 const lines=[`${dayLabel(t.date)} 我在${t.region.city}有一段陪同工作，约的是当地时间 ${range(t)}。`,'结束后我再跟你说一声。']
 copyPreview('给信任的人报个平安',t.done?'今天的工作结束了，跟你报个平安。':lines.join('\n'),'<p class="tip">没有附上客人资料或实时位置。需要的话，自己补上大致区域。</p>')
}

function plan(){
 const {quote,terms}=publicOffer(db.profile.offer||{})
 const offer=[db.profile.offer?.kind,quote,terms].filter(Boolean).join('\n')
 const start=dayKey(when(day,-((when(day).getUTCDay()+6)%7)))
 const days=Array.from({length:7},(_,i)=>dayKey(when(start,i)))
 const schedule=events(day)
 const guestPast=!account&&day<today()
 const dayButtons=days.map(date=>{
  const all=events(date)
  const marks=(all.some(item=>item.extras)?'<i></i>':'')+(all.some(item=>!item.extras)?'<i class="busy"></i>':'')
  return btn('date:'+date,`<small>${date===today()?'今天':'周'+weekdays[when(date).getUTCDay()]}</small><b>${Number(date.slice(-2))}</b><span class="dots">${marks}</span>`,'day'+(date===day?' active':''),'',`aria-label="${dayLabel(date)}" aria-pressed="${date===day}"`)
 }).join('')
 const lines=schedule.map(item=>{
  const isTrip=!!item.extras
  return `<div class="entry"><div class="marker">${icon(isTrip?'route':'book')}</div><div class="fit"><h3>${escapeText(item.title)}</h3><div class="sub">${escapeText(item.region.city)} · ${time(item.start)} – ${time(occupiedTo(item))} ${isTrip?'· '+item.people+' 人'+(item.done?(pending(item)?' · 定金待处理':' · 已结束'):''):item.buffer?'· 提前 '+item.buffer+' 分钟留空':''}</div></div>${isTrip?btn('open:'+item.id,'看行程','secondary'):glyph('block:'+item.id,'edit','编辑'+item.title)}</div>`
 }).join('')
 const weekly=allowed(db.trips).filter(item=>!item.cancelled&&!isDemo(item.id)&&days.includes(item.date))
 const length=weekly.reduce((sum,item)=>sum+end(item)-item.start,0)
 return `<div class="greet"><div><h1>我的档期</h1><p class="sub">${btn("region",escapeText(db.region.city)+" · "+db.region.currency,"text citybtn","pin")}${db.region.zone==='Asia/Tokyo'?'日本时间':'按行程当地时间显示'}</p></div><div class="inline">${btn('newBlock','留给自己','plain','book')}${btn('newTrip','新建行程','primary','plus')}</div></div>
 ${account&&!db.trips.length&&!db.blocks.length&&localStorageAvailable()?`<section class="tip row"><span>这台设备上有访客记录，可以先核对再导入。</span>${btn('move','查看记录','text')}</section>`:''}
 <section class="card"><div class="heading"><div class="inline">${btn('prev','上周','text')}<h2>${Number(day.slice(0,4))} 年 ${Number(day.slice(5,7))} 月</h2>${btn('nextWeek','下周','text')}</div><input aria-label="跳转日期" type="date" id="jump" value="${day}"></div><div class="week">${dayButtons}</div></section>
 <div class="layout"><div class="stack"><section class="card"><div class="row"><h2>${dayLabel(day)}</h2>${btn('today','回到今天','text')}</div> ${lines||(guestPast?`<div class="tip past-day"><span>登录后可回看以前的安排。</span>${guestGuard('trips')}</div>`:'<p class="tip">这天空着。可以接单，也可以好好休息。</p>')}
 <div class="pair plan-share">${btn('available','生成可约卡','secondary','cal')}${btn('replyStart','回复档期','secondary','chat')}</div></section></div>
 <div class="stack"><section class="card"><h2>${icon('leaf')}这周的节奏</h2><div class="strong">${weekly.length} 次陪同 · ${Math.floor(length/60)} 小时${length%60?length%60+' 分钟':''}</div><p class="sub calm">绿色圆点是行程，金色圆点是私人安排。生成可约卡时，只会显示你选的空闲时段。</p></section>
 <section class="card"><div class="row"><h2>${icon('heart')}我的信息</h2>${btn('profile','修改','text','edit')}</div><h3>${escapeText(db.profile.name)||'关于我'}</h3><p class="sub calm">${escapeText(db.profile.about)||'写写你的经历、常住城市和性格，制卡时可以选用。'}</p>${offer?`<p class="tip profile-offer">${escapeText(offer)}</p>`:''}<div class="actionbar">${btn('defaults','收费与接单时间','text','tune')}${btn('favorites','收藏地点','text','pin')}</div></section></div></div>`
}


const planName=plan=>plan==='applied'?'抵扣服务费':'退还客人'
const depositPlan=plan=>selectField('约定怎么处理','depositPlan',[['returned','行程后退还客人'],['applied','抵扣服务费']],plan)
const pending=t=>Book.totals(t).pending
function pastDeposits(exclude=''){
 if(!account)return []
 return db.trips.filter(t=>t.id!==exclude&&!isDemo(t.id)&&Book.isPast(t)&&pending(t)>0)
  .sort((a,b)=>b.date.localeCompare(a.date)||b.start-a.start)
}
function depositReminder(exclude=''){
 const previous=pastDeposits(exclude)
 if(!previous.length)return ''
 const link=previous.length===1?'invoice:'+previous[0].id:'reviewDeposits:'+exclude
 return `<aside class="row tip amber held-deposit"><span class="icon-text">${icon('heart',17)}此前还有 ${previous.length} 笔定金待核对</span>${btn(link,'看账单','text')}</aside>`
}
function reviewDeposits(exclude){
 const rows=pastDeposits(exclude)
 const items=rows.map(t=>`<button type="button" class="record" data-do="invoice:${t.id}">
  <span class="record-info"><strong>${escapeText(t.title)}</strong><span class="meta">${t.date} · ${t.cancelled?'已取消，定金待处理':planName(t.deposit.plan)}</span></span>
  <span class="tag amber">${money(pending(t),t)}</span><span class="arrow" aria-hidden="true">›</span>
 </button>`).join('')
 modal('待核对的定金',`<p class="sub">按实际情况记账，取消单可核对退还和保留金额。</p>${items}`)
}
function depositCard(t){
 const dep=t.deposit
 const value=pending(t)
 const log=dep.log.map(row=>`<div class="ledger"><span>${row.mode==='applied'?'已抵扣服务费':'已退还客人'}</span><span>${money(row.amount,t)}</span></div>`).join('')
 return `<section class="card deposit ${value?'owed':''}"><div class="row"><h2>${icon('heart',21)}定金</h2>${dep.log.length?btn('undoDeposit','撤销上次记录','text'):btn('editDeposit',dep.amount?'修改':'记定金','text','edit')}</div>
 ${dep.amount?`<div class="ledger"><span>收到定金</span><strong>${money(dep.amount,t)}</strong></div>${log}
 ${value?`<div class="row"><strong>待处理 ${money(value,t)}</strong><span class="tag amber">约定${planName(dep.plan)}</span></div>
 <div class="pair">${btn('settle:returned','记退还',dep.plan==='returned'?'primary':'plain')}${btn('settle:applied','抵服务费',dep.plan==='applied'?'primary':'plain','',Book.totals(t).credit?'':'disabled')}</div>
 <p class="sub calm">${t.pricePending?(t.billing==='hourly'?'确认时薪和时长后可抵扣定金。':'填好服务费后可抵扣定金。'):Book.totals(t).credit?'按约定确认后再记，定金只抵服务费。':'已没有可抵扣的服务费，请核对退还金额。'}这里只记账，不会转账。</p>`:'<div class="tag">已全部处理</div>'}`:'<p class="sub">收到定金再记。道别时会提醒你按约定处理。</p>'}</section>`
}
function depositNote(t){
 if(!pending(t))return ''
 return `<div class="tip amber settlement"><strong>定金还有 ${money(pending(t),t)} 待处理</strong><p>约好${planName(t.deposit.plan)}，方便时记一下就好。</p>${btn('tab:bill','去处理定金','text','bill')}</div>`
}
function editDeposit(t){
 if(t.deposit.log.length)return
 form('记录已收定金',amountField('实收定金','deposit',t.deposit.amount||'')+depositPlan(t.deposit.plan)+
 `<p class="tip">与普通收款分开记。${t.paid?'已收款里如果包含这笔钱，请先从已收款中减去对应金额。':''}填 0 可清除还没处理的记录。</p>`,'保存定金',data=>{
  t.deposit={amount:+data.deposit,plan:data.depositPlan,log:[],applied:0,returned:0}
  changed('定金记录已更新',false,'bill')
 })
}
function settleForm(t,mode){
 const apply=mode==='applied'
 const {pending,credit,due}=Book.totals(t)
 const limit=apply?credit:pending
 if(!limit)return
 form(apply?'定金抵扣服务费':'记录已退定金',`<p class="tip">${apply?'只抵扣未收的服务费，不抵垫付。':'请先实际退给客人，再记录金额。这里只记账，不会转账。'}</p>`+
 amountField(apply?'本次抵扣':'实际已退','amount',limit)+
 `<p class="sub" id="afterAmount"></p><label class="check"><input type="checkbox" required>${apply?'已和客人确认抵扣金额':'我已把这笔钱退给客人'}</label>`,apply?'确认抵扣':'确认已退',data=>{
  try{Book.settle(t,mode,+data.amount)}catch(err){return err.message}
  changed(pending>+data.amount?'已记录，剩余定金会继续提醒':'定金已处理好',false,'bill')
 })
 const input=get('[name=amount]')
 input.max=limit
 input.min=input.step
 input.oninput=()=>{
  const n=+input.value
  const next=due-(apply?n:0)
  const balance=t.pricePending?'':(next>=0?'还需收取':'多收')+' '+money(Math.abs(next),t)+'，'
  get('#afterAmount').textContent=n>0&&n<=limit?`记好后，${balance}待处理定金 ${money(pending-n,t)}。`:'最多可记 '+money(limit,t)
 }
 input.oninput()
}
function summaryText(t){
 const dep=t.deposit
 if(!dep.amount)return []
 return [`已收定金 ${money(dep.amount,t)}`,dep.applied?'已抵服务费 '+money(dep.applied,t):'',dep.returned?'已退定金 '+money(dep.returned,t):'',pending(t)?`定金待处理 ${money(pending(t),t)}（约定${planName(dep.plan)}）`:''].filter(Boolean)
}


function durationLabel(minutes){
 const hours=Math.floor(minutes/60),rest=minutes%60
 return [hours?hours+' 小时':'',rest||!hours?rest+' 分钟':''].filter(Boolean).join(' ')
}
function rateLabel(t){
 return money(t.hourlyRate,t)+'/小时'
}
function pendingPriceLabel(t){
 if(t.billing!=='hourly')return '待填一口价'
 return t.hourlyRate===null?'待填时薪':rateLabel(t)+' · 待确认时长'
}
function pricingFields(t,withDuration=false,seed=db.defaults){
 const currency=t?.region.currency||seed.region?.currency||seed.currency
 const locked=Book.currencyLocked(t)
 const minutes=t?.billedMinutes
 const source=t||seed
 const mode=source.billing
 const modeField=t?.extras.length?'<input name="billing" type="hidden" value="fixed"><div>一口价 · 已约定延长</div>':
  selectField('计费方式','billing',[['hourly','按小时'],['fixed','一口价']],mode)
 const optionalAmount=(label,key,value)=>amountField(label,key,value??'',currency).replace('required ','placeholder="可稍后填" ')
 return `<div class="two pricing-select">${modeField}${currencyField(currency,locked)}</div>
 ${locked?'<p class="meta">已有定金、收支或延长记录，本单沿用原币种。</p>':''}
 <fieldset class="fields" id="hourlyFields">
 ${optionalAmount('每小时收费','hourlyRate',source.hourlyRate)}
 ${withDuration?`<div class="duration-group"><strong>实际计费时长</strong><div class="two">
 ${field('小时','hours',minutes==null?'':Math.floor(minutes/60),'number','min="0" max="24" step="1" inputmode="numeric" placeholder="待确认"')}
 ${field('分钟','minutes',minutes==null?'':minutes%60,'number','min="0" max="59" step="1" inputmode="numeric" placeholder="0"')}</div>
 <p class="meta">两个都留空时，只保存时薪。按分钟计算，最终金额按币种精度四舍五入。</p></div>`:''}
 <p class="tip" id="pricePreview" role="status"></p>
 </fieldset>
 <fieldset class="fields" id="fixedFields">
 ${optionalAmount('一口价总额','price',mode==='fixed'&&!source.pricePending?source.price:null)}
 <p class="meta">填写整单服务费，定金和垫付单独记。</p></fieldset>
 ${!locked&&t?`<label class="check" id="currencyConfirm" hidden><input type="checkbox" name="currencyChecked">已核对新币种和金额，手帖不会自动换算。</label>`:''}`
}
function priceFrom(data,t){
 const hourly=data.billing==='hourly'
 const value=hourly?data.hourlyRate:data.price
 let minutes=t?.billedMinutes??null
 if(hourly&&'hours' in data){
  minutes=data.hours===''&&data.minutes===''?null:Number(data.hours)*60+Number(data.minutes)
 }
 return Book.pricing(data.billing,data.currency,value===''?null:Number(value),minutes)
}
function wirePricing(t){
 const node=sheet.querySelector('form')
 const fields=node.elements
 const hourly=get('#hourlyFields'),fixed=get('#fixedFields')
 const confirm=get('#currencyConfirm')
 function refresh(){
  const isHourly=fields.billing.value==='hourly',currency=fields.currency.value
  hourly.disabled=hourly.hidden=!isHourly
  fixed.disabled=fixed.hidden=isHourly
  if(confirm){
   confirm.hidden=currency===t.region.currency
   fields.currencyChecked.required=!confirm.hidden
  }
  for(const input of node.querySelectorAll('[data-cash]')){
   input.step=10**-Book.digits(currency)
   input.previousElementSibling.querySelector('.cashUnit').textContent='（'+unit(currency)+'）'
  }
  const amount=isHourly?fields.hourlyRate.value:fields.price.value
  if(get('#pricingSummary'))get('#pricingSummary').textContent=amount===''?(isHourly?'按小时':'一口价')+' · '+unit(currency):amount+' '+currency+(isHourly?'/小时':'')
  const suggestion=get('#suggestedDeposit')
  if(suggestion)suggestion.hidden=currency!==db.defaults.currency||!!fields.deposit.value
  if(!isHourly)return
  const preview=get('#pricePreview')
  if(node.id==='defaultsForm'){
   preview.textContent='新行程只带入单价。实际计费时长由你确认。'
   return
  }
  try{
   const terms=priceFrom(Object.fromEntries(new FormData(node)),t)
   const sample={...terms,region:{currency}}
   if(terms.pricePending){
    preview.textContent=fields.hours?'确认实际时长后，手帖会在这里算出服务费。':'预计结束只用于排档期。实际时长可以稍后在「本单账单」确认。'
   }else{
    preview.innerHTML=`<span>${rateLabel(sample)} × ${durationLabel(terms.billedMinutes)}</span><strong>服务费 ${money(terms.price,sample)}</strong>`
   }
  }catch(error){preview.textContent=error.message}
 }
 fields.billing.onchange=refresh
 fields.currency.onchange=()=>{
  if(confirm)fields.currencyChecked.checked=false
  if(!t){
   const amounts=[...node.querySelectorAll('[data-cash]')]
   if(amounts.some(input=>input.value!=='')){
    for(const input of amounts)input.value=''
    get('#currencyNote').hidden=false
   }
  }
  refresh()
 }
 hourly.oninput=refresh
 fixed.oninput=refresh
 if(fields.deposit)fields.deposit.oninput=refresh
 refresh()
}
function unpricedBill(t){
 const ready=t.billing==='hourly'&&t.hourlyRate!==null
 return `<div class="greet"><div><h1>这单的账</h1><p class="sub">${escapeText(t.region.city)} · ${escapeText(t.title)} · ${dayLabel(t.date)}</p></div>
 <div class="inline">${ready?btn('quote','服务报价','plain','copy'):''}${btn('quickBill','记一笔','primary','plus')}</div></div>
 <div class="layout accounts"><section class="card"><div class="row"><h2>${icon('bill')}${ready?'待确认计费时长':pendingPriceLabel(t)}</h2><span class="tag">${t.region.currency}</span></div>
 ${ready?`<div class="rate-line">${rateLabel(t)}</div>`:''}
 <p class="sub">${t.billing==='hourly'?'预留 '+range(t)+'，仅用于排档期。确认实际计费时长后，再计算服务费和应收。':'谈好费用后再填，就能算出剩余应收金额。'}</p>
 <div class="pair">${btn('setFee',ready?'确认计费时长':'填写费用','primary',ready?'clock':'edit')}${btn('receive','记收款','plain','plus')}</div>
 ${t.paid?`<div class="ledger">已收款（不含定金）<span>${money(t.paid,t)}</span></div>`:''}
 ${t.expenses.map((item,i)=>`<div class="ledger"><span>${escapeText(item.label)} · ${item.own?'自用':'垫付'}</span><span>${money(item.money,t)}</span>${glyph('entry:'+i,'edit','编辑'+item.label)}</div>`).join('')}
 </section>${depositCard(t)}</div>`
}
function setFee(t){
 if(t.extras.length)return
 form(t.billing==='hourly'?'时薪和计费时长':'本单费用',pricingFields(t,true),'保存费用',data=>{
  let terms
  try{terms=priceFrom(data,t)}catch(error){return error.message}
  if((terms.pricePending||terms.price<t.deposit.applied)&&t.deposit.applied)return '已抵扣定金，请先核对抵扣记录。'
  if(Book.currencyLocked(t)&&data.currency!==t.region.currency)return '本单已有金额记录，不能变更币种。'
  Object.assign(t,terms)
  t.region={...t.region,currency:data.currency}
  changed(terms.pricePending?'已保存，可稍后补充':'服务费已更新',false,'bill')
 })
 wirePricing(t)
}

function bill(t){
 if(t.pricePending)return unpricedBill(t)
 const amount=due(t)
 const credit=t.deposit.plan==='applied'?Book.totals(t).credit:0
 const preview=credit?`<div class="amount"><strong>抵扣后预计还需收</strong><b>${money(amount-credit)}</b></div><p class="sub calm">按约定抵扣 ${money(credit)} 后的预估。请在上方确认，当前还没抵扣。${pending(t)>credit?'剩下的 '+money(pending(t)-credit)+' 请核对是否要退还。':''}</p>`:''
 const row=(name,value)=>`<div class="ledger"><span>${escapeText(name)}</span><span>${escapeText(value)}</span></div>`
 const costs=own=>t.expenses.map((line,i)=>line.own===own?`<div class="ledger"><span class="fit">${escapeText(line.label)}</span><span>${money(line.money)}</span>${glyph('entry:'+i,'edit','编辑'+line.label)}</div>`:'').join('')
 const hourly=t.billing==='hourly'
 const balance=`<section class="card"><div class="row fee-heading"><h2>${icon('bill',22)}${hourly?'按小时计费':'一口价'} <span class="tag">${t.region.currency}</span></h2>${t.extras.length?'':btn('setFee','修改计费','text','edit')}</div>
 ${hourly?`<p class="sub">${rateLabel(t)} × ${durationLabel(t.billedMinutes)}</p>`:''}
 ${row('陪同服务费',money(t.price))}
 ${t.extras.map(line=>row('已确认延长 '+line.minutes+' 分钟',money(line.money))).join('')}
 ${costs(false)}${row('已收款（不含定金）',(t.paid?'− ':'')+money(t.paid))}${t.deposit.applied?row('定金已抵扣','− '+money(t.deposit.applied)):''}
 ${preview||`<div class="amount"><strong>${amount>0?(pending(t)?'处理定金前待收':'还需收取'):amount<0?'应退还':pending(t)?'费用已清，定金待处理':'已经结清'}</strong><b>${money(Math.abs(amount))}</b></div>`}
 <div class="pair">${btn('receive','记收款','plain','plus')}${btn('statement','账单明细','primary','copy')}</div>
 ${t.done||hourly?'':`<details class="jp"><summary>双方已谈妥延长时间</summary><div class="pair">${btn('offer','记下约定','secondary','clock')}${t.extras.length?btn('undoExtra','撤销上次记录','plain'):''}</div></details>`}</section>`
 const personal=`<section class="card"><div class="row"><h2>${icon('lock')}自己的收支</h2><span class="only">仅自己</span></div>${row('陪同服务费',money(t.price+extCost(t)))}${costs(true)}${row('扣除个人花费后',money(t.price+extCost(t)-spent(t,true)))}<p class="sub">不把代客垫付算成收入。</p>
 <div class="pair">${btn('own','记个人花费','secondary','plus')}</div></section>`
 return `<div class="greet"><div><h1>这单的账</h1><p class="sub">${escapeText(t.region.city)} · ${escapeText(t.title)} · ${dayLabel(t.date)} · ${hourly?'预留 ':''}${range(t)}</p></div>
 <div class="inline">${btn('quote','服务报价','plain','copy')}${btn('quickBill','记一笔','primary','plus')}</div></div>
 <div class="layout accounts"><div class="stack">${pending(t)?depositCard(t):''}${balance}${pending(t)?'':depositCard(t)}</div>${personal}</div>`
}

const sheet=get('#sheet')
const field=(title,key,value='',type='text',extra='')=>`<label>${title}<input name="${key}" type="${type}" value="${escapeText(value)}" ${extra}></label>`
const amountField=(title,key,value='',currency=trip()?.region.currency||db.region.currency)=>field('<span>'+title+'<span class="cashUnit">（'+unit(currency)+'）</span></span>',key,value,'number','required min="0" max="9999999" step="'+10**-Book.digits(currency)+'" data-cash inputmode="decimal"')
const box=(title,key,value='',limit=200)=>`<label>${title}<textarea name="${key}" rows="3" maxlength="${limit}">${escapeText(value)}</textarea></label>`
const timing=(from,to,endLabel='结束')=>`<div class="two">${field('开始','start',time(from),'time','required')}${field(endLabel,'end',time(to),'time','required')}</div>`
function modal(title,body){
 releasePreview()
 sheet.innerHTML=`<div class="dialogtop row"><h2 id="sheetTitle">${title}</h2>${glyph('close','close','关闭')}</div><div class="inside">${body}</div>`
 if(!sheet.open)sheet.showModal()
 sheet.scrollTop=0
}
function form(title,fields,submit,onSubmit,alt=''){
 modal(title,`<form><div class="fields">${fields}</div><div role="alert" class="err"></div><div class="pair">${alt}<button class="primary" type="submit">${submit}</button></div></form>`)
 sheet.querySelector('form').addEventListener('invalid',event=>{const fold=event.target.closest('details');if(fold)fold.open=true},true)
 sheet.querySelector('form').onsubmit=event=>{
  event.preventDefault()
  const data=Object.fromEntries(new FormData(event.target))
  for(const key in data)data[key]=String(data[key]).trim()
  const error=onSubmit(data)
  if(error&&sheet.querySelector('.err')){sheet.querySelector('.err').textContent=error;sheet.querySelector('.err').scrollIntoView({block:'nearest'})}
 }
}
function changed(message='',top=false,...features){
 sheet.close()
 saveChange(message,...features);render()
 if(top)window.scrollTo(0,0)
 if(!account&&!storageOk)tell(guestWarning())
 else if(!account&&message)tell(message)
}
function confirmAction(title,description,submit,callback){
 form(title,`<p>${escapeText(description)}</p>`,submit,callback,btn('close','先等等','plain'))
}

function copyPreview(title,content,more=''){
 modal(title,`${more}<p class="sub">只复制下方内容，由你决定发给谁。</p><textarea aria-label="可编辑分享内容" class="copybox" rows="9" id="copyContent">${escapeText(content)}</textarea>${btn('copy','复制文案','primary wide','copy')}<div class="err" role="status"></div>`)
}
function asText(t,mode){
 const linebreak=String.fromCharCode(10)
 const hourly=t.billing==='hourly'
 const schedule=hourly?(mode==='share'?'预计 '+range(t):time(t.start)+' 碰面'):range(t)
 const items=[`${t.title} · ${dayLabel(t.date)}`,`${t.region.city}当地时间 ${schedule}，${t.people} 人`]
 if(mode==='share'){
   items.push('',needsMeeting(t)?'碰面地点稍后再确认。':'碰面地点 · '+meetPlace(t))
   if(!needsMeeting(t)&&t.stops[0].text&&t.stops[0].text!=='集合地点')items.push(t.stops[0].text)
   items.push('',...t.stops.slice(1).filter(line=>!line.skip).map(line=>line.title+(line.text?' · '+line.text:'')),'','路线可以随时商量，有特别想去的地方，提前告诉我就好。')
 }else{
   if(hourly){
     items.push('','陪同单价 '+rateLabel(t))
     if(t.pricePending)items.push('按双方确认的实际时长计费。')
     else items.push('计费时长 '+durationLabel(t.billedMinutes),'陪同费用 '+money(t.price,t))
   }else items.push('',`陪同费用 ${money(t.price,t)}`,...t.extras.map(item=>`已确认延长 ${item.minutes} 分钟，${money(item.money,t)}`))
   if(mode==='statement'){
     items.push(...t.expenses.filter(line=>!line.own).map(line=>`${line.label} ${money(line.money,t)}`),`已收款（不含定金） ${money(t.paid,t)}`,...summaryText(t),pending(t)?'定金处理后再确认最终余额。':due(t)===0?'已结清':(due(t)>0?'还需支付 ':'应退还 ')+money(Math.abs(due(t)),t),'有疑问随时告诉我，谢谢今天的同行。')
   }else items.push(...summaryText(t),hourly?'需要延长或垫付时，咱们先商量好。':'临时调整路线不会自动加钱。需要延长或垫付时，咱们先商量好。')
 }
 return items.join(linebreak)
}
function checkHours(date,start,finish,exclude,region=db.region){
 if(!/^\d{4}-\d\d-\d\d$/.test(date))return '请选择有效的日期。'
 if(start>=finish||finish>=1440||start<0)return '请选择当天的时间，结束要晚于开始。'
 if(!Number.isFinite(instant(date,start,region))||!Number.isFinite(instant(date,finish,region)))return '这个时间在当地不存在，请核对夏令时。'
 const hit=conflict(date,start,finish,exclude,region)
 if(hit)return `这段时间已留给「${hit.title}」${hit.buffer?'和之前的通勤、休息':''}，换个时间更从容。`
}
function blockEditor(item,region=db.region){
 form(item?'调整私人安排':'留给自己的时间',`<div class="tip">${icon('lock',16)} ${escapeText((item?.region||region).city)}当地时间 · 仅自己可见。</div>`+field('安排名称（工作、通勤或休息等）','title',item?.title||'','text','required maxlength="30"')+field('日期','date',item?.date||day,'date','required')+timing(item?.start??540,item?.end??720)+field('提前留出的通勤与休息时间（分钟）','buffer',item?.buffer??30,'number','min="0" max="360" step="1" required inputmode="numeric"'),'保存',data=>{
  const entry={region:item?.region||{...region},id:item?.id||getId(),title:data.title,date:data.date,start:min(data.start),end:min(data.end),buffer:Number(data.buffer)}
  if(!data.title)return '写个名字，方便自己认出来。'
  if(!account&&entry.date<today(entry.region))return '请先登录，再补记过去的安排。'
  if(entry.start>=entry.end)return '结束时间要晚于开始。'
  const problem=checkHours(entry.date,entry.start-entry.buffer,entry.end,item?.id,entry.region)
  if(problem)return problem
  if(item)Object.assign(item,entry)
  else db.blocks.push(entry)
  day=entry.date
  changed('已经帮你留出这段时间',false,'schedule')
 },item?btn('removeBlock:'+item.id,'移除','plain'):'')
}

function checkCommute(slot,t,extending=false){
 if(!db.defaults.buffer)return true
 const node=sheet.querySelector('form'),old=node.querySelector('#commute')
 const warning=Intake.commute(allowed(availabilityEntries()),slot,db.defaults.buffer,t?.id,extending)
 const stamp=JSON.stringify([slot.date,slot.region.zone,slot.start,slot.end,warning])
 if(warning&&old?.dataset.stamp===stamp&&old.querySelector('input').checked)return true
 old?.remove()
 if(!warning)return true
 const {message}=warning,suggested=t?.extras?.length?null:warning.suggested
 const adjust=suggested?`<button type="button" class="plain wide">调整为 ${time(suggested.start)} – ${time(suggested.end)}</button>`:''
 const error=node.querySelector('.err')
 error.textContent=''
 error.insertAdjacentHTML('beforebegin',`<div class="tip amber" id="commute" role="alert">${escapeText(message)}${adjust}<label class="check"><input type="checkbox">这次来得及，保持原约定</label></div>`)
 const notice=get('#commute')
 notice.dataset.stamp=stamp
 node.oninput=event=>{
  if(['date','start','end','zone','city','preset','until'].includes(event.target.name))notice.remove()
 }
 if(suggested)notice.querySelector('button').onclick=()=>{
  node.elements.start.value=time(suggested.start)
  node.elements.end.value=time(suggested.end)
  if(node.elements.chat)node.elements.start.dispatchEvent(new Event('input',{bubbles:true}))
  notice.remove()
  node.elements.start.scrollIntoView({block:'center'})
 }
 notice.scrollIntoView({block:'center'})
 return false
}

function tripEditor(t,source,fromPlace,booking){
 const seed=booking||Book.tripDraft(db,source)
 if(fromPlace)seed.region=PlaceMaps.draftRegion(seed.region,fromPlace.city)
 const region=t?.region||seed.region
 const kind=t?.kind??seed.kind
 const planned=t?.extras?.length>0
 const area=`<details class="regionedit"><summary id="regionTitle">城市设置</summary><div class="fields">${regionFields(region)}<p class="meta">更换城市不会改动收款币种。</p></div></details>`
 const name=field('行程名称','title',t?.title||'','text','maxlength="26" placeholder="不填就用碰面地点"')
 const details=`<div class="two trip-name">${name}${field('客人人数','people',t?.people||1,'number','min="1" max="30" required inputmode="numeric"')}</div>`+serviceFields(kind,'trip')
 const meeting=t?'':field('碰面地点（可稍后补）','meet',fromPlace?.title||'','text','maxlength="60" placeholder="车站出口、酒店名，没定就留空"')+favoritePicker('meet')
 const dateTime=field('日期','date',t?.date||booking?.date||(source||fromPlace?today(region):day),'date','required')+timing(t?.start??source?.start??booking?.start??780,t?.end??source?.end??booking?.end??1020,'预计结束')
 const fee=pricingFields(t,false,seed)
 const route=seed.route.join('\n')
 const extraDeposit=db.defaults.deposit?`<button type="button" class="text suggest" id="suggestedDeposit">已收 ${money(db.defaults.deposit,{region:db.region})}，填入</button>`:''
 const extras=t?'':`<details class="optional"><summary>费用和定金<span id="pricingSummary" class="meta"></span></summary><div class="fields">${fee}
 ${currencyNote()}${amountField('实收定金','deposit','',region.currency).replace('required ','placeholder="没收就留空" ')}${extraDeposit}${depositPlan(db.defaults.plan)}
 <label class="check"><input type="checkbox" name="rememberRates">记住这次的收费和定金约定</label><p class="meta">只作下次填写参考，实收定金仍需手动记录。</p></div></details>
 <details class="optional" ${source?'open':''}><summary>人数、服务类型、路线和偏好</summary><div class="fields">${details}${box('想去的地方，每行一站','route',route,Math.max(2000,route.length))}${favoritePicker()}${box('客人偏好（仅自己看）','wish')}</div></details>
 <details class="optional"><summary>从聊天记录填入时间和人数</summary>${box('仅在本机识别日期、时间和人数','chat','',800)}${btn('parse','识别并填入','text','edit')}<div class="meta" role="status" id="parsed"></div></details>`
 const review=source?'<p class="tip">请核对路线，碰面地点可以稍后补。上次的备注、备选地点、计费时长和收支都已清空。</p>':
  fromPlace&&region.city!==db.region.city?'<p class="tip">已填入收藏的城市。请核对时区，收费和币种仍按常用设置。</p>':
  booking?'<p class="tip">已带入所选时段'+(booking.hourlyRate!==null||booking.price!==null?'和常用报价':'')+'。回复中手动修改的内容请在这里核对。保存后才占用档期。</p>':''
 const fields=t?area+details+dateTime+fee+(planned?'<p class="meta">双方已确认延长，原始时间和费用已锁定。</p>':''):review+area+meeting+dateTime+'<div class="folds">'+extras+'</div>'
 form(t?'编辑行程':source&&route?'复用路线':'新建行程',fields,'保存行程',data=>{
  const location=t?meetPlace(t):data.meet||pendingPlace
  const title=data.title||(location===pendingPlace?data.city+'陪同':location).slice(0,26)
  if(!t&&get('#parsed select'))return '聊天里有多个选择，请先核对，或点「保留手填」。'
  let terms
  try{terms=priceFrom(data,t)}catch(error){return error.message}
  const update={region:regionFrom(data),title,people:Number(data.people),kind:CardOptions.tripKind(data.kind,kind),start:min(data.start),end:min(data.end),date:data.date,...terms}
  if(update.kind.length>CardOptions.tripLimit)return '服务类型最多填写 '+CardOptions.tripLimit+' 字。'
  if(!update.region.city)return '请核对服务城市。'
  if(!account&&update.date<today(update.region))return '访客可以记录今天和以后的行程。补记历史行程请先登录。'
  if(Book.currencyLocked(t)&&update.region.currency!==region.currency)return '本单已有金额记录，不能变更币种。'
  if(t&&t.deposit.applied&&(update.pricePending||update.price+extCost(t)+1e-7<t.deposit.applied))return '已抵扣金额超过服务费，请先核对定金。'
  if(planned&&['date','start','end','price'].some(key=>t[key]!==update[key]))return '已有双方确认的延长，不能再调整原始时间和报价。'
  const finish=update.end+(t?extTime(t):0)
  const problem=checkHours(update.date,update.start,finish,t?.id,update.region)
  if(problem)return problem
  const moved=!t||t.region.zone!==update.region.zone||['date','start','end'].some(key=>t[key]!==update[key])
  if(moved&&!checkCommute({...update,end:finish},t))return
  const billed=t?Object.keys(terms).some(key=>t[key]!==terms[key])||t.region.currency!==update.region.currency:!terms.pricePending||terms.hourlyRate!==null||Number(data.deposit)>0
  if(t)Object.assign(t,update)
  else{
    const places=[location,...data.route.split('\n').map(name=>name.trim()).filter(Boolean)]
    if(places.length>10000||places.some(place=>place.length>500))return '每个地点请分行填写，单个地点不超过 500 字。'
    if(data.rememberRates){
     const deposit=data.deposit===''&&db.defaults.currency===data.currency?db.defaults.deposit:Number(data.deposit)||null
     db.defaults=workSettings(data,terms,db.defaults,deposit)
     db.region={...db.region,currency:data.currency}
    }
    const entry={...update,deposit:{amount:+data.deposit,plan:data.depositPlan,applied:0,returned:0,log:[]},tasks:[],id:getId(),wish:data.wish,note:'',extras:[],expenses:[],paid:0,stops:places.map((title,i)=>({title,text:i?'':'集合地点'}))}
    db.trips.push(entry)
    db.id=entry.id
  }
  if(!t)filters=archiveState()
  day=update.date;page='walk'
  changed('行程已保存',true,'trip',billed?'bill':'',t?'':'trip_create',source&&placesReused(seed.route,data.route)?'reuse':'')
 },t?activeTripButton(t,'cancelTrip:edit','取消行程','plain'):'')
 wireServices(sheet.querySelector('form'),sheet.querySelector('.err'),'trip')
 wireRegion()
 wirePricing(t)
 if(!t){
  recordUse('trip_start')
  const form=sheet.querySelector('form')
  form.addEventListener('input',event=>{
   if(!['date','start','end','people'].includes(event.target.name))return
   const output=get('#parsed')
   if(output.textContent&&!output.querySelector('select'))output.textContent=tripInputSummary(form.elements)
  })
  wireFavoritePicker('meet','meet')
  wireFavoritePicker('route')
  const suggestion=get('#suggestedDeposit')
  if(suggestion)suggestion.onclick=()=>{
   const input=sheet.querySelector('input[name="deposit"]')
   input.value=db.defaults.deposit
   input.dispatchEvent(new Event('input'))
  }
 }
 if(planned)for(const name of ['date','start','end','price'])sheet.querySelector('[name="'+name+'"]').readOnly=true
}

function tripInputSummary(fields){
 const {date,start,end,people}=fields
 return '当前填写 '+[date.value,(start.value||'待填')+'–'+(end.value||'待填'),people.value?people.value+' 人':''].filter(Boolean).join(' · ')+'。请核对后再保存。'
}

function parseChat(){
 const fields=sheet.querySelector('form').elements
 const now=today({zone:fields.zone.value})
 const {dates,times,people}=Intake.chat(fields.chat.value,now,fields.date.value)
 const output=get('#parsed'),done=[]
 output.innerHTML=''
 function choose(label,values,assign,display=String){
  if(!values.length)return
  function apply(value){get('#commute')?.remove();assign(value);done.push(label)}
  if(values.length===1){apply(values[0]);return}
  output.insertAdjacentHTML('beforeend',selectField('请核对'+label,'chatChoice',[['','请选择'],...values.map((v,i)=>[String(i),display(v)]),['skip','保留手填']],''))
  const control=output.lastElementChild.querySelector('select')
  control.required=true
  control.onchange=()=>{
   if(!control.value)return
   if(control.value!=='skip')apply(values[+control.value])
   control.parentElement.remove()
   summary()
  }
 }
 function summary(){
  if(output.querySelector('select'))return
  output.textContent=done.length?'已带入'+done.join('、')+'。'+tripInputSummary(fields):'请手动核对日期、时间和人数。'
  sheet.querySelector('.err').textContent=''
 }
 choose('日期和年份',dates,date=>{fields.date.value=date},date=>date+(date<now?'（补录）':''))
 choose('时间',times,slot=>{
  const [start,end]=slot.split('–')
  fields.start.value=start
  if(end)fields.end.value=end
 })
 choose('人数',people,n=>{fields.people.value=n},n=>n+' 人')
 summary()
 fields.chat.oninput=()=>{output.textContent='聊天有改动，请重新识别或手动核对。'}
}



function stopEditor(t,i){
 const current=t.stops[i]
 const variants=current?`<div class="group">
 ${btn('skip:'+i,current.skip?'列入计划':'改成备选','secondary')}
 ${i<t.stops.length-1?btn('later:'+i,'往后移','plain'):''}${i>1?btn('earlier:'+i,'往前移','plain'):''}
 ${btn('removeStop:'+i,'移除','plain')}</div>`:''
 const favorite=`<label class="check"><input type="checkbox" name="collect">把地点名收藏到「${escapeText(t.region.city)}」</label>`
 form(current?'调整地点':'加一个地点',(current?'':favoritePicker())+field('地点','title',current?.title||'','text','required maxlength="60"')+box('想做什么（写在行程单上）','text',current?.text||'',100)+favorite+variants,'保存',data=>{
  if(!data.title)return '请填上地点。'
  const collect=data.collect
  delete data.collect
  if(collect){
   const place={title:data.title,city:t.region.city,note:'',id:getId()}
   const issue=favoriteIssue(place)
   if(issue)return issue
   db.favorites.unshift(place)
  }
  if(current){if(current.title!==data.title){current.rest=false;current.done=false}Object.assign(current,data)}
  else t.stops.push(data)
  changed(collect?'已更新路线并收藏地点':'路线已更新',false,'trip',collect?'favorite':'')
 })
 if(!current)wireFavoritePicker('title')
}

function expenseEditor(t,own,i){
 const current=t.expenses[i]
 form(own?'记个人花费':'记代客垫付',`<p class="tip">${own?'只有自己能看到，不会向客人收取。':'只记客人同意报销的金额，会显示在共同账单上。'}</p>`+
 field('项目','label',current?.label||'','text','required maxlength="32"')+amountField('金额','money',current?.money??''),'记好了',data=>{
   if(!data.label||Number(data.money)<=0)return '请写清项目和实际金额。'
   if(!current&&t.expenses.length>=10000)return '本单费用记录已达上限，请先整理。'
   try{Book.pricing('fixed',t.region.currency,Number(data.money))}catch(error){return error.message}
   const row={label:data.label,own,money:Number(data.money)}
   if(current)Object.assign(current,row)
   else t.expenses.push(row)
   changed(own?'已存入自己的收支':'已记入垫付明细',false,'bill')
 },current?btn('removeExpense:'+i,'移除','plain'):'')
}

function recordExtension(t){
 const available=emptyTime(t)-end(t)
 if(available<1){
   modal('后面已有安排',`<p>后面已有安排，可以把没逛完的地点留给客人。</p><div class="pair">${btn('close','关闭','plain')}${btn('places','选地点','primary')}</div>`)
   return
 }
 const hasNext=!!later(t),room=available-db.defaults.buffer
 const next=hasNext?'下一段安排从 '+time(emptyTime(t))+' 起占用。'+(db.defaults.buffer?(room>0?'留足路程建议在 '+time(end(t)+room)+' 前结束。':'延长会占用常用预留时间。'):''):''
 form('记下已谈妥的时间',`<p class="tip">原定 ${time(end(t))} 结束。${next}这里只记账，不会扣款。</p>`+
 field('新的结束时间','until',time(end(t)+Math.min(30,hasNext&&room>0?room:available)),'time','required')+
 amountField('额外费用，可填 0','money')+
 '<label class="check"><input type="checkbox" required name="agreed">已和客人说好时间及费用</label>','记入账单',data=>{
    const finish=min(data.until)
    const issue=checkHours(t.date,t.start,finish,t.id,t.region)
    if(issue)return issue
    if(finish<=end(t))return '请填写原定时间之后的结束时间。'
    if(finish>emptyTime(t))return '这会占用下一段安排或预留的通勤时间。'
    if(!checkCommute({...t,end:finish},t,true))return
    t.extras.push({minutes:finish-end(t),money:+data.money})
    changed('已按约定更新账单',false,'bill')
 })
}


function cardChoices(key,title,more,selected){
 const choices=key==='about'?CardOptions.styles:CardOptions.services
 const expanded=choices.slice(6).some(name=>selected.includes(name))
 return `<div class="card-choices" data-choices="${key}">
  <div class="row"><span>${title}</span><button type="button" class="text" aria-controls="${key}Options" aria-expanded="${expanded}" data-more="${more}">${expanded?'收起':more}</button></div>
  <div class="card-chips" id="${key}Options" role="group" aria-label="${title}">${choices.map((name,i)=>`<button type="button" aria-label="${name}" aria-pressed="${selected.includes(name)}" ${i>=6&&!expanded?'hidden':''}>${name}</button>`).join('')}</div>
 </div>`
}
function wireChoices(node,key,apply){
 const group=node.querySelector(`[data-choices="${key}"]`)
 const more=group.querySelector('[data-more]'),buttons=group.querySelectorAll('[aria-pressed]')
 more.onclick=()=>{
  const expand=more.getAttribute('aria-expanded')==='false'
  more.setAttribute('aria-expanded',String(expand))
  more.textContent=expand?'收起':more.dataset.more
  buttons.forEach((button,i)=>{if(i>=6)button.hidden=!expand})
 }
 for(const button of buttons)button.onclick=()=>apply(button.textContent)
 return selected=>{
  for(const button of buttons)button.setAttribute('aria-pressed',String(selected.includes(button.textContent)))
 }
}
function serviceFields(kind,mode='poster'){
 const isTrip=mode==='trip',label=isTrip?'服务类型':'想提供的服务'
 if(isTrip&&kind==='陪同')kind=''
 return `<div class="service-fields">
  ${cardChoices('kind',label+'（可多选）','更多服务',CardOptions.parts(kind))}
  <label>${isTrip?'':'<span class="meta">可以直接改写，配文以第一项为主</span>'}
   <textarea aria-label="${label}" name="kind" rows="1" maxlength="${isTrip?CardOptions.tripLimit:CardOptions.limit}" placeholder="${isTrip?'可自填，留空默认陪同':'也可以自己写，如美术馆看展'}">${escapeText(kind)}</textarea>
  </label></div>`
}
function wireServices(node,error,mode='poster'){
 const input=node.elements.kind
 const toggle=mode==='trip'?CardOptions.toggleTrip:CardOptions.toggle
 const refresh=wireChoices(node,'kind',service=>{
  const next=toggle(input.value,service)
  if(next.length>input.maxLength){
   error.textContent='服务名称较长，精简一下再添加吧。'
   error.scrollIntoView({block:'nearest'})
   return
  }
  input.value=next
  update()
 })
 function update(){
  error.textContent=''
  refresh(CardOptions.parts(input.value))
  input.rows=1
  const overflow=input.scrollHeight-input.clientHeight
  if(overflow>0)input.rows+=Math.round(overflow/parseFloat(getComputedStyle(input).lineHeight))
 }
 input.oninput=update
 update()
}
function profileFields({name,about}){
 return field('公开昵称','name',name,'text',`maxlength="${Math.max(14,name?.length||0)}" placeholder="不填也可以"`)+`<div class="intro-fields">
  <div class="row"><label for="profileAbout">关于我</label>
   <button type="button" class="text" id="undoIntro" hidden>恢复原文</button></div>
  <textarea id="profileAbout" name="about" rows="3" maxlength="${Math.max(86,about?.length||0)}" placeholder="例如，女，在东京读大二，在日 3 年。ENFJ，喜欢拍照，性格随和。">${escapeText(about)}</textarea>
  ${cardChoices('about','选个例子，按真实情况改','更多模板',CardOptions.matchedIntro(about))}
  <p class="meta">身份、在日年数、熟悉的街区和性格都可以写。只写愿意公开的部分。</p>
 </div>`
}
function wireProfile(node,original){
 const input=node.elements.about,undo=node.querySelector('#undoIntro')
 const refresh=wireChoices(node,'about',style=>{
  if(original===undefined||!CardOptions.matchedIntro(input.value).length)original=input.value
  input.value=CardOptions.intros[style]
  update()
 })
 function update(){
  refresh(CardOptions.matchedIntro(input.value))
  undo.hidden=original===undefined||input.value===original
  undo.textContent=original?'恢复原文':'撤销套用'
 }
 undo.onclick=()=>{input.value=original;original=undefined;update()}
 input.oninput=update
 update()
 return ()=>original
}
function publicOffer(options){
 return CardOptions.offerText(db.defaults,options,amount=>money(amount,{region:db.region}),durationLabel)
}
function offerFields(options){
 const price=publicOffer({showPrice:true}).quote
 const minimum=publicOffer({showMinimum:true}).quote
 return `<section class="card-offer">
  <div class="row"><strong>收费和预约要求</strong><button type="button" class="text" id="offerPrefs">${price?'修改常用报价':'设置常用报价'}</button></div>
  ${price?`<label class="check"><input type="checkbox" name="showPrice" ${options.showPrice?'checked':''}>公开报价 · ${escapeText(price)}</label>`:'<p class="meta">还没设置常用报价，可以先不写价格。</p>'}
  <label class="check"><input type="checkbox" name="showMinimum" ${options.showMinimum?'checked':''}>注明 ${escapeText(minimum)}</label>
  <label>预约说明（可选）<textarea name="terms" maxlength="80" rows="2" placeholder="例如，提前一天约，最多 3 人。交通和门票另计。">${escapeText(options.terms)}</textarea></label>
  <p class="meta">勾选项和预约说明会出现在可约卡与两种配文里。不会带入定金或客人账单。</p>
 </section>`
}
function profileEditor(previous){
 const info=previous||{...db.profile,...db.profile.offer}
 form('我的信息',profileFields(info)+serviceFields(info.kind||'','profile')+offerFields(info)+
  '<p class="meta">昵称也用于碰面信息。这里保存的内容，下次制卡时可以再改。</p>','保存介绍',data=>{
   const kind=CardOptions.parts(data.kind).join(' · ')
   if(kind.length>CardOptions.limit)return '服务名称较长，精简一下再保存吧。'
   const offer={}
   if(kind)offer.kind=kind
   if(data.terms)offer.terms=data.terms
   if(data.showPrice)offer.showPrice=true
   if(data.showMinimum)offer.showMinimum=true
   db.profile={name:data.name,about:data.about}
   if(Object.keys(offer).length)db.profile.offer=offer
   changed(data.name||data.about||db.profile.offer?'公开信息已更新':'已清空公开信息')
 })
 const node=sheet.querySelector('form')
 node.classList.add('profile-form')
 const original=wireProfile(node,previous?.originalIntro)
 wireServices(node,node.querySelector('.err'),'profile')
 get('#offerPrefs').onclick=()=>{
  const draft={...Object.fromEntries(new FormData(node)),originalIntro:original()}
  defaultsEditor(()=>profileEditor(draft),false,true)
 }
}
const availabilityEntries=()=>[...db.trips,...db.blocks].filter(row=>!row.cancelled&&!isDemo(row.id))
function availability(previous,mode='poster'){
 const reply=mode==='reply'
 if(!previous)recordUse(reply?'reply_start':'poster_start')
 const {region,defaults,profile}=db
 const local=region.zone==='Asia/Tokyo'?'日本时间':'当地时间'
 const info=previous||profile
 const include=previous?!!previous.include:!!(profile.name||profile.about)
 const hourly=defaults.billing==='hourly'
 const value=hourly?defaults.hourlyRate:defaults.price
 const quote=value==null?'':hourly?'每小时 '+money(value,{region})+'，按双方确认的实际时长计费。':'一口价 '+money(value,{region})+'。'
 let focused=previous?.focused||(page==='plan'&&day>today()?day:'')
 let period=previous?.period||(focused?'day':'recent')
 let options=[]
 const periods=[['recent','未来 7 天'],['next','下周'],['custom','自选日期']]
 const minimum=durationLabel(defaults.minMinutes)+'起约'
 const offer=(quote?`<label class="check reply-rate"><input type="checkbox" name="rate" ${previous?.rate===false?'':'checked'}>附上报价 · ${escapeText(quote)}</label>`:'<p class="meta">尚未设置常用报价，可以在回复里直接补充。</p>')+
 `<label class="check reply-rate"><input type="checkbox" name="showMinimum" ${previous?.showMinimum?'checked':''}>注明 ${minimum}</label>`
 const service=reply?'':serviceFields(previous?.kind??profile.offer?.kind??'城市散步 · 购物陪同')+
 `<div class="public-info"><label class="check"><input name="include" type="checkbox" ${include?'checked':''}>在卡片和小红书配文中介绍我</label>
 <p class="meta" id="introHint" ${include?'hidden':''}>勾选后可以套用介绍模板，也可以自己写。</p>
 <details class="optional" ${include?'':'hidden'}><summary>关于我 · ${escapeText(info.name)||'填写公开信息'}</summary>
 <div class="fields">${profileFields(info)}<p class="meta">这里只改本次内容。常用介绍可以在「我的信息」里保存。</p></div></details></div>`+
 offerFields(previous||profile.offer||{})
 form(reply?'回复客人档期':'挑选可约时段',`
 <div class="slot-picker">
  <div class="row"><strong>${escapeText(region.city)} · ${local}</strong><button type="button" class="text" id="slotPrefs">${icon('tune',16)}常用设置</button></div>
  <p class="meta">${time(defaults.start)} – ${time(defaults.end)} · 至少 ${durationLabel(defaults.minMinutes)}${defaults.buffer?' · 前后各留 '+defaults.buffer+' 分钟':''}</p>
  <div class="slot-periods" role="group" aria-label="日期范围">${periods.map(([key,title])=>`<button type="button" data-period="${key}">${title}</button>`).join('')}</div>
  ${focused?'<button type="button" class="text wide" data-period="day"></button>':''}
  <div id="slotChoices"></div>
 </div>${reply?offer:service}`,reply?'预览回复':'生成可约卡',data=>{
  const slots=selected().sort(Availability.byStart)
  const issue=Availability.check(db,availabilityEntries(),slots)
  if(issue)return issue
  if(data.showMinimum&&slots.some(s=>s.end-s.start<defaults.minMinutes)){
   return '所选时段中有短于起约时长的空档。请调整时间，或取消勾选「注明 '+minimum+'」。'
  }
  if(!reply){
   const services=CardOptions.parts(data.kind)
   if(!services.length)return '请选择或填写想提供的服务。'
   const warning=CardOptions.checkPublic({城市:region.city,服务:data.kind,公开昵称:data.include&&data.name,关于我:data.include&&data.about,预约说明:data.terms})
   if(warning)return warning
   data.kind=services.join(' · ')
   if(data.kind.length>CardOptions.limit)return '服务名称较长，精简一下再生成吧。'
  }
  const draft={...data,period,focused,slots,scene:previous?.scene,rate:quote?!!data.rate:undefined,originalIntro:originalIntro?.()}
  if(reply)availabilityReply(draft,(draft.rate?quote:'')+(data.showMinimum?minimum+'。':''))
  else poster(draft)
 })
 const node=sheet.querySelector('form'),choices=get('#slotChoices')
 node.classList.add('slot-form')
 const error=node.querySelector('.err')
 let originalIntro
 if(!reply){
  wireServices(node,error)
  originalIntro=wireProfile(node,previous?.originalIntro)
  const toggle=node.elements.include,details=node.querySelector('.public-info details')
  toggle.onchange=()=>{
   details.hidden=!toggle.checked
   details.open=toggle.checked
   get('#introHint').hidden=toggle.checked
  }
 }
 function selected(){
  if(period==='custom')return Array.from(choices.querySelectorAll('.manual-slot'),row=>({
   date:row.querySelector('[name=date]').value,
   start:min(row.querySelector('[name=start]').value),end:min(row.querySelector('[name=end]').value)
  }))
  return Array.from(choices.querySelectorAll('input:checked'),input=>options[+input.value])
 }
 function customSlot(date){
  const [first]=Availability.suggest(db,availabilityEntries(),date)
  return first||{date}
 }
 function renderSlots(picked){
  error.textContent=''
  for(const button of node.querySelectorAll('[data-period]'))button.setAttribute('aria-pressed',String(button.dataset.period===period))
  if(focused){
   const focusButton=node.querySelector('[data-period=day]')
   focusButton.className=(period==='day'?'secondary':'text')+' wide'
   focusButton.textContent='只看 '+dayLabel(focused)
  }
  if(period==='custom'){
   if(!picked.length)picked=[options[0]||customSlot(focused||today())]
   choices.innerHTML=`<p class="meta">可在常用时段外另选，仍会核对已占用和预留的时间。</p>`+
    picked.map((slot,i)=>`<div class="manual-slot">
     <div class="row">${field('日期','date',slot.date,'date',`min="${today()}" max="9999-12-31" required`)}
     ${picked.length>1?`<button type="button" class="text" data-remove="${i}" aria-label="移除时段 ${i+1}">移除</button>`:''}</div>
     ${Number.isFinite(slot.start)&&Number.isFinite(slot.end)?timing(slot.start,slot.end):
      '<div class="two">'+field('开始','start',Number.isFinite(slot.start)?time(slot.start):'','time','required')+field('结束','end',Number.isFinite(slot.end)?time(slot.end):'','time','required')+'</div>'}</div>`).join('')+
    (picked.length<Availability.maxSlots?`<button type="button" class="text wide" id="slotAdd">${icon('plus',16)}再加一个时段</button>`:'')
   for(const button of choices.querySelectorAll('[data-remove]'))button.onclick=()=>renderSlots(selected().filter((s,i)=>i!==+button.dataset.remove))
   const add=choices.querySelector('#slotAdd')
   if(add)add.onclick=()=>{
    const slots=selected(),last=slots.at(-1)
    const next=last.date&&last.date<'9999-12-31'?dayKey(when(last.date,1)):today()
    renderSlots([...slots,customSlot(next)])
    choices.querySelector('#slotAdd,.manual-slot:last-child')?.scrollIntoView({block:'nearest'})
   }
   return
  }
  const entries=availabilityEntries()
  options=Availability.suggest(db,entries,period==='day'?focused:period)
  if(!options.length){
   if(period==='day'){
    let next=''
    for(let i=1;i<=7;i++){
     const date=dayKey(when(focused,i))
     if(date<=focused)break
     if(Availability.suggest(db,entries,date).length){next=date;break}
    }
    choices.innerHTML='<p class="tip">当天没有符合接单时长和预留时间的空档。可点「自选日期」另填。</p>'+
     (next?`<button type="button" class="text wide" id="nextOpen">看下一个可约日 · ${dayLabel(next)}</button>`:'')
    if(next)get('#nextOpen').onclick=()=>{focused=next;renderSlots([])}
    return
   }
   choices.innerHTML='<p class="tip">这几天没有符合设置的空档。可以换个日期，或调整常用设置。</p>'
   return
  }
  choices.innerHTML=`<div class="row slot-toolbar"><span class="meta" id="slotCount" aria-live="polite"></span>
   <button type="button" id="slotEditHours" class="text">${icon('edit',14)}去常用设置改时间</button>
   <button type="button" id="slotAll" class="text"></button></div>
   <div class="slot-grid">${options.map((s,i)=>{
    const checked=picked.some(p=>p.date===s.date&&p.start===s.start&&p.end===s.end)
    return `<label><input type="checkbox" value="${i}" ${checked?'checked':''}><span>${dayLabel(s.date)}<strong>${time(s.start)} – ${time(s.end)}</strong></span></label>`
   }).join('')}</div>
   <p class="meta">${options.length>Availability.maxSlots?'最多选 '+Availability.maxSlots+' 个空档。':''}只改这一次的时间，可点「自选日期」。</p>`
  get('#slotEditHours').onclick=editHours
  const all=get('#slotAll'),boxes=choices.querySelectorAll('input')
  function refresh(){
   const count=selected().length
   error.textContent=''
   get('#slotCount').textContent=count?'已选 '+count+' 个空档':'选择空档'
   all.hidden=boxes.length>Availability.maxSlots&&!count
   all.textContent=count===boxes.length||boxes.length>Availability.maxSlots?'清空':'全选'
  }
  all.onclick=()=>{
   const checked=boxes.length<=Availability.maxSlots&&selected().length!==boxes.length
   boxes.forEach(box=>{box.checked=checked})
   refresh()
  }
  for(const box of boxes)box.onchange=()=>{
   if(selected().length>Availability.maxSlots){box.checked=false;error.textContent='最多可选 '+Availability.maxSlots+' 个时段。';return}
   refresh()
  }
  refresh()
 }
 for(const button of node.querySelectorAll('[data-period]'))button.onclick=()=>{
  if(period===button.dataset.period)return
  const picked=selected()
  period=button.dataset.period
  renderSlots(picked)
 }
 function editHours(pricing=false){
  const current={...Object.fromEntries(new FormData(node)),period,focused,slots:selected(),scene:previous?.scene,rate:quote?!!node.elements.rate?.checked:undefined,originalIntro:originalIntro?.()}
  defaultsEditor(()=>availability(current,mode),false,pricing===true)
 }
 if(!reply)get('#offerPrefs').onclick=()=>editHours(true)
 get('#slotPrefs').onclick=editHours
 renderSlots(previous?.slots||[])
}
const availabilityWindows=slots=>slots.map(s=>({date:s.date.slice(0,4)+'年'+dayLabel(s.date),start:time(s.start),end:time(s.end)}))
async function copyAvailability(editor,feedback,slots,feature){
 const issue=Availability.check(db,availabilityEntries(),slots)
 if(issue){feedback.textContent=issue;return}
 if(!editor.value.trim()){feedback.textContent='先写点想说的话吧。';return}
 let ok=false
 try{await navigator.clipboard.writeText(editor.value);ok=true}
 catch{
  editor.focus()
  editor.select()
  editor.setSelectionRange(0,editor.value.length)
  try{ok=document.execCommand('copy')}catch{}
 }
 if(!editor.isConnected||!sheet.open)return
 if(ok&&feature)recordUse(feature)
 feedback.textContent=ok?'已复制，发送前记得核对时间。':'已选中文字，长按即可复制。'
}
function availabilityReply(data,quote){
 const windows=availabilityWindows(data.slots)
 const text=Availability.reply(db.region,windows,quote)
 const multiple=windows.length>1
 const pick=multiple?selectField('客人选定的时段','confirmedSlot',[['','请选择'],...windows.map((s,i)=>[String(i),data.slots[i].date+' '+s.start+'–'+s.end])],''):''
 modal('给客人的回复',`<p class="sub">核对时间与报价，可以直接修改。不会占用档期。</p>
  <textarea aria-label="可编辑回复" class="copybox" id="replyDraft" rows="10">${escapeText(text)}</textarea>
  <div class="err" role="status"></div><div class="pair">${btn('changeSlots','重选时段','plain','cal')}${btn('copyReply','复制回复','primary','copy')}</div>
  <div class="divider"></div>${pick}
  <button type="button" id="bookSlot" class="text wide">${icon('plus',16)}${multiple?'按所选时段新建行程':'客人确认了，按这个时段新建'}</button>`)
 get('[data-do=changeSlots]').onclick=()=>availability(data,'reply')
 get('[data-do=copyReply]').onclick=()=>copyAvailability(get('#replyDraft'),sheet.querySelector('.err'),data.slots,'reply_copy')
 const start=get('#bookSlot'),choice=get('[name=confirmedSlot]')
 if(multiple){
  start.disabled=true
  choice.onchange=()=>{start.disabled=choice.value===''}
 }
 start.onclick=()=>{
  const slot=data.slots[multiple?choice.value:0]
  if(!slot)return
  const issue=Availability.check(db,availabilityEntries(),[slot])
  if(issue){sheet.querySelector('.err').textContent=issue;return}
  tripEditor(null,null,null,Intake.booking(db,slot,data.rate))
 }
}
function poster(data){
 const windows=availabilityWindows(data.slots)
 const {city,zone}=db.region
 const {name='',about=''}=data.include?data:{}
 const {quote,terms}=publicOffer(data)
 const text=Book.captions({city,zone,name,about,kind:data.kind,windows,quote,terms})
 const local=zone==='Asia/Tokyo'?'日本时间':city+'当地时间'
 const themes=AvailabilityCard.themes(zone)
 const asset=src=>src.startsWith('card-')?src+'?v='+(document.documentElement.dataset.build||'372'):src
 const alt=escapeText([city,'可约',data.kind,local,...windows.map(s=>s.date+' '+s.start+' – '+s.end),name,about,quote,terms].filter(Boolean).join(' '))
 modal('我的可约卡',`<div class="poster-shelf">
 <div class="row"><strong>选背景</strong><small id="posterSize" role="status"></small></div>
 <div class="poster-themes" role="group" aria-label="选择可约卡背景">${themes.map(t=>`<button type="button" data-scene="${t.id}"><img src="${asset(t.thumb)}" alt="">${t.label}</button>`).join('')}</div>
 <p id="posterNotice" class="meta" role="status" hidden></p>
 <div id="posterPicture"></div>
 <div class="row caption-note"><strong>配文可编辑</strong>${btn('editPoster','修改卡片','text','edit')}</div>
 <div class="pair caption-pick">${btn('captionRed','小红书配文','secondary','edit')}${btn('captionFriends','朋友圈配文','secondary','chat')}</div>
 <div id="captionBox"><textarea id="draft" rows="7" aria-label="可编辑配文"></textarea><div class="err" role="status"></div><div class="pair">${btn('copyDraft','复制配文','primary','copy')}</div></div>
 <p class="meta">切换平台会保留修改。重新生成卡片会更新配文，不会自动发布。</p></div>`)
 const drafts={...text}
 const editor=get('#draft')
 let current=''
 function choose(which){
  const switching=!!current
  if(switching)drafts[current]=editor.value
  current=which
  editor.value=drafts[which]
  editor.rows=which==='red'?8:4
  checkDraft()
  get('[data-do=captionRed]').setAttribute('aria-pressed',String(which==='red'))
  get('[data-do=captionFriends]').setAttribute('aria-pressed',String(which==='moments'))
  if(switching)get('#captionBox').scrollIntoView({block:'nearest'})
 }
 const feedback=get('#captionBox .err')
 function checkDraft(){
  const risk=CardOptions.contactRisk(editor.value)
  feedback.textContent=risk?'配文中可能有'+risk+'。'+(current==='red'?'请修改后再复制到小红书。':'发布前请确认是否保留。'):''
  return !!risk&&current==='red'
 }
 editor.oninput=checkDraft
 choose('red')
 get('[data-do=editPoster]').onclick=()=>availability(data)
 get('[data-do=captionRed]').onclick=()=>choose('red')
 get('[data-do=captionFriends]').onclick=()=>choose('moments')
 get('[data-do=copyDraft]').onclick=()=>{
  if(!checkDraft())copyAvailability(editor,feedback,data.slots)
 }
 const picture=get('#posterPicture'),notice=get('#posterNotice'),size=get('#posterSize')
 const buttons=sheet.querySelectorAll('[data-scene]')
 picture.addEventListener('click',event=>{
  const button=event.target.closest('.picture-tools button')
  if(!button||button.dataset.do==='folderForget'||button.dataset.do==='usePicker')return
  const issue=Availability.check(db,availabilityEntries(),data.slots)
  if(issue){event.stopPropagation();picture.querySelector('.meta').textContent=issue}
 },true)
 function show(theme){
  data.scene=theme.id
  for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.scene===theme.id))
  releasePreview()
  notice.hidden=true
  size.textContent=''
  // 每次更换背景都替换画布和保存按钮。晚返回的图片和 PNG 不得覆盖当前选择。
  picture.innerHTML=`<canvas width="108" height="144" id="poster" class="preview-img" role="img" aria-label="${alt}"></canvas>${pictureControls(true)}`
  const canvas=get('#poster'),image=new Image()
  const timer=setTimeout(()=>render(null),8000)
  function render(background){
   clearTimeout(timer)
   image.onload=image.onerror=null
   if(!canvas.isConnected||!sheet.open)return
   if(!background){
    notice.textContent='背景暂时没加载好，已用纯色排版。点选同一背景可重试。'
    notice.hidden=false
   }
   function generate(scale){
    if(!canvas.isConnected||!sheet.open)return
    function retry(){
     if(scale>1)return generate(1)
     size.textContent=''
     picture.querySelector('.meta').textContent='图片生成失败，请重新选择背景或减少时段后再试。'
    }
    try{
     AvailabilityCard.draw(canvas,theme,background,{city,kind:data.kind,windows,local,name,about,quote,terms},scale)
     size.textContent='PNG · '+canvas.width+' × '+canvas.height
     presentPicture(canvas,city+'可约-'+data.slots[0].date+'-'+theme.label+'.png','poster',retry)
    }catch{retry()}
   }
   generate(1.5)
  }
  image.onload=()=>render(image)
  image.onerror=()=>render(null)
  image.src=asset(theme.src)
 }
 buttons.forEach((button,i)=>{button.onclick=()=>show(themes[i])})
 show(themes.find(t=>t.id===data.scene)||themes[0])
}

async function action(command,tripId){
 const [key,arg]=command.split(':')
 const i=Number(arg),t=trip()
 if(tripId&&(!t||t.id!==tripId||t.done)){
  sheet.close()
  render()
  tell('当前行程已变化，请重新打开核对。')
  return
 }
 if(key==='defaults'){defaultsEditor();return}
 if(key==='monthly'||key==='monthlyRetry')return showMonthlyReport(key==='monthlyRetry'?Monthly.activeMonth():'')
 if(key==='replyStart'){availability(undefined,'reply');return}
 if(key==='reuse'&&account&&t&&Book.isPast(t)&&!isDemo(t.id)){tripEditor(null,t);return}
 if(key==='favorites'){favoriteList();return}
 if(t&&i===0&&['placeMap','copyPlace','savePlace'].includes(key)&&needsMeeting(t)){meetingEditor(t);return}
 if((key==='placeMap'||key==='savePlace')&&t?.stops[i]){
  const title=i===0?meetPlace(t):t.stops[i].title
  const {city,zone,map}=t.region
  const placeKey=Book.favoriteKey({city,title})
  const saved=db.favorites.find(item=>Book.favoriteKey(item)===placeKey)
  if(key==='placeMap')PlaceMaps.show({city,zone,map,title,address:saved?.details?.address})
  else favoriteEditor(saved,null,{title,city})
  return
 }
 if(key==='install'){HomeScreen.guide();return}
 if(key==='dismissInstall'){HomeScreen.dismiss();return}
 if(key==='reviewDeposits'&&account){reviewDeposits(arg);return}
 if(key==='cancelDeposit'){resolveCancelledDeposit(db.trips.find(row=>row.id===arg));return}
 if(['account','login','register','logout','backup','import','move','legacyMove','legacyBackup','previousMove','previousBackup','readImport','retry','reload','region','feedback','myFeedback','guestPrivacy'].includes(key)){await accountAction(key);return}
 if(key==='setFee'){setFee(t);return}
 if(key==='editDeposit'){editDeposit(t);return}
 if(key==='settle'){settleForm(t,arg);return}
 if(key==='undoDeposit'&&t.deposit.log.length){
  const last=t.deposit.log.at(-1)
  confirmAction('撤销上次定金记录？',planName(last.mode)+' '+money(last.amount)+' 会恢复为待处理。这里只改账本，实际转账无法撤回。','确认撤销',()=>{Book.undo(t);changed('已恢复为待处理',false,'bill')})
  return
 }
 if(key==='close'){sheet.close();return}
 if(key==='copy'){
   const area=get('#copyContent')
   try{await navigator.clipboard.writeText(area.value);sheet.close();tell('已复制，可以粘贴到聊天里')}
   catch{area.focus();area.select();sheet.querySelector('.err').textContent='已选中文案，请长按或用系统复制。'}
   return
 }

 if(key==='locked'||(key==='filter'&&arg==='past'&&!account)){signInForHistory(key==='locked'?arg:page);return}
 if(key==='historyLogin'||key==='historyRegister'){loginForm(key==='historyRegister',arg);return}
 if(key==='posterStart'){day=today();availability();return}
 if(key==='filter'||key==='clearFilter'){
  if(key==='filter')filters[page].mode=arg
  else filters[page]=archiveState()[page]
  render();return
 }
 if(key==='copyPlace'){await copyPlace(i===0?meetPlace(t):t.stops[i].title);return}
 if(key==='list'){page='trips';sheet.close();render();window.scrollTo(0,0);return}
 if(key==='startTrip'){day=today();tripEditor(null);return}
 if(key==='tab'||key==='home'||key==='schedule'||key==='open'||key==='invoice'){
   const fromDetail=page==='walk'||page==='bill'
   if(key==='open'||key==='invoice'){
    const selected=db.trips.find(row=>row.id===arg)
    if(!selected||!account&&(Book.isPast(selected)||isDemo(selected.id))){signInForHistory(key==='invoice'?'bills':'trips');return}
    db.id=arg;page=key==='invoice'?'bill':'walk';if(!account)save()
   }
   else page=key==='tab'?arg:key==='schedule'?'plan':'walk'
   if(key==='home'||(key==='tab'&&arg==='walk'&&(!fromDetail||!t||isDemo(t.id)))){
    page=startPage()
    if(page==='plan')page='welcome'
   }
   if(page==='plan'){
    day=fromDetail&&t?t.date:today()
    recordUse('schedule_view')
   }
   get('#notice').textContent=''
   sheet.close();render();window.scrollTo(0,0);return
 }
 if(key==='meeting'){meetingEditor(t);return}
 if(key==='jumpRoute'||key==='jumpTasks'){
  const target=get(key==='jumpRoute'?'.route-card':'.memo')
  target.scrollIntoView({block:'start'})
  target.tabIndex=-1;target.focus({preventScroll:true})
  return
 }
 if(key==='visited'&&t&&!t.done&&i>0&&t.stops[i]&&!t.stops[i].skip){
  const stop=t.stops[i]
  stop.done=!stop.done
  const message=stop.done?'已标记到过，再点可撤销':'已撤销到过标记'
  saveChange(message,'trip');render()
  get('[data-do="visited:'+i+'"]')?.focus({preventScroll:true})
  if(!account)tell(storageOk?message:guestWarning())
  return
 }
 if(key==='meetText'){meetText(t);return}
 if(key==='places'){pickPlaces(t);return}
 if(key==='safety'){safety(t);return}
 if(key==='personal'){day=t.date;blockEditor(null,t.region);return}
 if(key==='return'){returnCard();return}
 if(key==='task'){taskEditor(t,i);return}
 if(key==='dropTask'){confirmAction('移除待办？',t.tasks[i].text,'移除',()=>{t.tasks.splice(i,1);changed('',false,'trip')});return}
 if(key==='preference'){
   form('私人备忘',box('客人的偏好和需要照顾的地方','wish',t.wish,180)+box('我的备忘','note',t.note)+'<div class="tip">这两项只给自己看，分享行程时不会带上。</div>','保存',data=>{Object.assign(t,data);changed('已保存',false,'trip')});return
 }
 if(['share','quote','statement'].includes(key)){
   copyPreview({share:'客人行程单',quote:'服务报价',statement:'账单明细'}[key],asText(t,key))
   recordUse('share')
   return
 }
 if(key==='finish'){
   const reminder=CardOptions.serviceHints(t.kind).finish
   const count=tasks(t).filter(task=>!task.done).length
   modal('分别前',`${QuickBill.review(t)}<p class="tip amber">${escapeText(reminder)}</p>
   <div class="pair">${btn('return','做回程卡','secondary','train')}${btn('places','留几个地点','secondary','map')}</div>
   <div class="divider"></div><p class="sub">${count?'还有 '+count+' 件待办，结束后会继续保留。':''}结束只做标记，不会改动费用。</p>
   ${account?'':'<div class="tip calm">结束后要登录并导入访客记录才能回看。可以先把账对好，再安心收工。</div>'}
   <div class="pair">${btn('close','返回','plain')}${activeTripButton(t,'finishNow','已道别，收好行程','primary')}</div>
   ${activeTripButton(t,'cancelTrip','这次没能成行？取消行程','text wide farewell-cancel')}`)
   return
 }
 if(key==='finishNow'){
  if(!account&&(!storageOk||guestError)){sheet.close();tell('本机暂时无法保存，行程还没有结束。请先备份。');return}
  t.done=true
  if(!account)page=startPage()
  changed(account?'已收好，辛苦了':'',true,'trip')
  if(!account&&!storageOk){t.done=false;db.id=t.id;page='walk';render();return}
  if(!account&&storageOk)signInForHistory('trips',true)
  return
 }
 if(key==='resume'){t.done=false;changed('',false,'trip');return}
 if(key==='stop'||key==='addStop'){stopEditor(t,i);return}
 if(key==='removeStop'){confirmAction('移除地点？',t.stops[i].title,'移除',()=>{t.stops.splice(i,1);changed('',false,'trip')});return}
 if(['skip','later','earlier'].includes(key)){
   const stop=t.stops[i]
   if(key==='skip'){stop.skip=!stop.skip;stop.done=false}
   else {const pos=i+(key==='later'?1:-1);t.stops.splice(i,1);t.stops.splice(pos,0,stop)}
   changed('路线已更新',false,'trip');return
 }

 if(['prev','nextWeek','today','date'].includes(key)){
   recordUse('schedule_view')
   day=key==='date'?arg:key==='today'?today():dayKey(when(day,key==='prev'?-7:7));render();return
 }
 if(!account&&key==='newBlock'&&day<today()){signInForHistory();return}
 if(key==='newBlock'||key==='block'){blockEditor(allowed(db.blocks).find(row=>row.id===arg));return}
 if(key==='removeBlock'){confirmAction('移除这段安排？','这段时间会重新空出来。','移除',()=>{db.blocks=db.blocks.filter(row=>row.id!==arg);changed('档期已更新',false,'schedule')});return}
 if(!account&&page==='plan'&&day<today()&&key==='newTrip'){signInForHistory();return}
 if(key==='newTrip'&&page!=='plan')day=today()
 if(key==='newTrip'||key==='editTrip'){tripEditor(key==='editTrip'?t:null);return}
 if(key==='cancelTrip'){cancelTrip(t,arg==='edit');return}
 if(key==='deleteMistake'&&!t.done&&!pending(t)){
  confirmAction('彻底删除这条误录？','「'+t.title+'」及其费用和退款记录将一起删除，无法恢复。正常取消请返回并选择保留账目。','确认删除误录',()=>{
   db.trips=db.trips.filter(item=>item.id!==t.id)
   db.id=''
   page=startPage()
   day=t.date
   changed('已删除误录',true,'trip')
  });return
 }
 if(key==='parse'){parseChat();return}
 if(key==='available'){availability();return}
 if(key==='profile'){profileEditor();return}
 if(key==='quickBill'){QuickBill.menu(t);return}
 if(key==='entry'||key==='expense'||key==='own'){expenseEditor(t,key==='entry'?t.expenses[i].own:key==='own',i);return}
 if(key==='removeExpense'){confirmAction('移除这笔记录？','收支会随之重新计算。','确认移除',()=>{t.expenses.splice(i,1);changed('明细已更新',false,'bill')});return}
 if(key==='receive'||key==='paid'){QuickBill.payment(t,key==='paid');return}
 if(key==='offer'&&t.billing==='fixed'){recordExtension(t);return}
 if(key==='undoExtra'&&t.extras.length){
   const last=t.extras.at(-1)
   if(Book.totals(t).fee-last.money+1e-7<t.deposit.applied){tell('请先核对已抵扣的定金。');return}
   confirmAction('撤销上次延长记录？',last.minutes+' 分钟、'+money(last.money)+' 将从账单移除。','撤销',()=>{t.extras.pop();changed('已撤销',false,'bill')});return
 }
}
document.addEventListener('click',event=>{
 const button=event.target.closest('[data-do]')
 if(button&&!button.disabled)action(button.dataset.do,button.dataset.tripId)
})
document.addEventListener('change',event=>{
 if(event.target.dataset.task!==undefined){
   const entry=tasks(trip())[Number(event.target.dataset.task)]
   if(entry){entry.done=event.target.checked;save('trip');render()}
 }
 if(event.target.id==='jump'&&event.target.value){day=event.target.value;recordUse('schedule_view');render()}
})
sheet.addEventListener('click',event=>{
 if(event.target!==sheet||sheet.oncancel)return
 const bounds=sheet.getBoundingClientRect()
 if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)sheet.close()
})

// 手机可能整晚停在同一页。日期变化时更新可见行程，保留正在填写的表单。
document.addEventListener('visibilitychange',checkDay)
sheet.addEventListener('close',checkDay)
sheet.addEventListener('close',()=>{if(!sheet.open)releasePreview()})
setInterval(checkDay,30000)
HomeScreen.renderBanner()
boot().then(()=>{if(hosted&&db)PageUpdates.start()})

