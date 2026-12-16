'use strict'

const Monthly=(()=>{
 const ledger=typeof module==='undefined'?Book:require('./book.js')
 const label=month=>month.slice(0,4)+' 年 '+Number(month.slice(5))+' 月'
 function shift(month,delta){
  const d=new Date(month+'-01T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth()+delta)
  return d.toISOString().slice(0,7)
 }

 // 沿用手帖的历史判断，按行程当地日期归月，不更改行程或结算状态。
 function summarize(trips,month,now=Date.now()){
  const groups=new Map(),days=new Set(),balances=new Map()
  const totals={month,count:0,days:0,timed:0,minutes:0,today:0,future:0,unsettled:[],currencies:[]}
  function groupFor(code){
   if(!groups.has(code)){
    groups.set(code,{code,count:0,fee:0,own:0,unpriced:0,unsettled:0})
    balances.set(code,{collect:0,refund:0,pending:0})
   }
   return groups.get(code)
  }
  for(const trip of ledger.list(trips,{month},now)){
   if(trip.cancelled){
    // 只计取消时明确保留的金额。旧单的实收、抵扣和退款记录不能用来反推。
    if(!totals.cancelled)totals.cancelled=[]
    const code=trip.region.currency,scale=10**ledger.digits(code)
    const own=trip.expenses.reduce((sum,e)=>sum+(e.own?Math.round(e.money*scale):0),0)/scale
    const item={id:trip.id,date:trip.date,title:trip.title,code,own}
    const deposit=trip.cancelDeposit
    if(deposit?.pending)item.pending=ledger.totals(trip).pending
    else if(deposit?.retained){
     const group=groupFor(code)
     group.retained=(group.retained||0)+Math.round(deposit.retained*scale)
     item.retained=deposit.retained
    }
    totals.cancelled.push(item)
    continue
   }
   if(!ledger.isPast(trip,now)){
    if(trip.date===ledger.wall(trip.region,now).toISOString().slice(0,10))totals.today++
    else totals.future++
    continue
   }
   const code=trip.region.currency
   const group=groupFor(code)
   const scale=10**ledger.digits(code)
   const {fee,due,pending}=ledger.totals(trip)
   const balance=balances.get(code)
   // 未处理的定金可能用于抵扣。此时不要把原价当作最终尾款。
   if(pending)balance.pending+=Math.round(pending*scale)
   else if(due>0)balance.collect+=Math.round(due*scale)
   else if(due<0)balance.refund+=Math.round(-due*scale)
   group.count++
   totals.count++
   days.add(trip.date)
   // 用最小货币单位分别累计，计费时长未填与明确填零分开。
   if(fee===null)group.unpriced++
   else group.fee+=Math.round(fee*scale)
   for(const item of trip.expenses)if(item.own)group.own+=Math.round(item.money*scale)
   if(trip.billing==='hourly'&&trip.billedMinutes!=null){
    totals.timed++
    totals.minutes+=trip.billedMinutes
   }
   const status=ledger.state(trip)
   if(status!=='paid'){
    group.unsettled++
    totals.unsettled.push({id:trip.id,title:trip.title,date:trip.date,code,status})
   }
  }
  totals.days=days.size
  totals.balances={}
  for(const group of groups.values()){
   const {code,fee,own,unpriced,count,retained=0}=group
   const scale=10**ledger.digits(code)
   const balance=balances.get(code)
   totals.balances[code]={collect:balance.collect/scale,refund:balance.refund/scale,pending:balance.pending/scale}
   totals.currencies.push({...group,fee:count&&unpriced===count?null:fee/scale,own:own/scale,
    ...(retained?{retained:retained/scale}:{}),net:unpriced?null:(fee+retained-own)/scale})
  }
  return totals
 }

 const amount=(value,code)=>value.toLocaleString('zh-CN',{maximumFractionDigits:ledger.digits(code)})
 function currencySection(group,previous,balance){
  const {code,count,fee,own,net,unpriced,unsettled,retained}=group
  const format=value=>amount(value,code)
  const name=unit(code)
  const comparison=previous.currencies.find(row=>row.code===code&&row.count)
  let note='上月没有同币种陪同记录'
  if(comparison){
   if(comparison.unpriced||unpriced)note='有服务费待确认，暂不比较'
   else{
    const delta=fee-comparison.fee
    note='上月服务费 '+format(comparison.fee)+'，'+(delta===0?'与本月持平':'本月'+(delta>0?'多 ':'少 ')+format(Math.abs(delta)))
   }
  }
  return `<section class="monthly-book">
   <div class="row"><h3>${name===code?code:name+' · '+code}</h3><span class="meta">${count?'陪同 '+count+' 单 · '+(unsettled?'待处理 '+unsettled+' 单':'已结清'):'仅有保留定金'}</span></div>
   <dl>
    <div><dt>已确认服务费</dt><dd>${fee===null?'待确认':format(fee)}</dd></div>
    ${retained?`<div><dt>取消行程保留定金</dt><dd>${format(retained)}</dd></div>`:''}
    <div><dt>个人支出</dt><dd>${format(own)}</dd></div>
    <div><dt>扣除支出后</dt><dd>${net===null?'待补全':format(net)}</dd></div>
   </dl>
   ${unpriced?`<p class="monthly-pending">${unpriced} 单服务费待确认，未计入服务费合计。</p>`:''}
   ${balance.collect||balance.refund||balance.pending?`<p class="monthly-pending">${[
    balance.collect?'待收 '+format(balance.collect):'',balance.refund?'待退 '+format(balance.refund):'',
    balance.pending?'定金待处理 '+format(balance.pending):''
   ].filter(Boolean).join(' · ')}</p>`:''}
   ${balance.pending?'<p class="meta">定金未处理的账单暂不合计尾款。</p>':''}
   ${count?`<p class="meta">${note}</p>`:''}
  </section>`
 }
 function outstanding(rows){
  if(!rows.length)return ''
  const state={deposit:'定金待处理',duration:'待确认时长',price:'待填费用',collect:'待收款',refund:'待退款'}
  return `<details class="monthly-review optional"><summary>待处理账单 · ${rows.length} 单</summary>
   ${rows.map(item=>`<button type="button" class="record" data-do="invoice:${escapeText(item.id)}">
    <span class="record-info"><strong>${escapeText(item.title)}</strong><span class="meta">${dayLabel(item.date)} · ${item.code}</span></span>
    <span class="tag amber">${state[item.status]}</span><span class="arrow" aria-hidden="true">›</span></button>`).join('')}
  </details>`
 }
 function cancellations(rows=[]){
  if(!rows.length)return ''
  const pending=rows.filter(item=>item.pending)
  const ordered=pending.length?[...pending,...rows.filter(item=>!item.pending)]:rows
  return `<details class="monthly-review optional"${pending.length?' open':''}>
   <summary><span>已取消 · ${rows.length} 单</span>${pending.length?`<span class="monthly-pending">${pending.length} 笔定金待协商</span>`:''}</summary>
   <p class="sub">取消单不计出勤、服务费和个人支出。${pending.length?'点开待协商的记录可处理定金。':'点开可看原账目。'}</p>
   ${ordered.map(item=>`<button type="button" class="record" data-do="invoice:${escapeText(item.id)}">
    <span class="record-info"><strong>${escapeText(item.title)}</strong>
     <span class="meta">${dayLabel(item.date)}${item.own?' · 个人花费 '+amount(item.own,item.code)+' '+item.code:''}</span>
     ${item.pending?`<span class="monthly-pending">定金待协商 · ${amount(item.pending,item.code)} ${item.code}</span>`:''}
     ${item.retained?`<span class="meta">保留定金 · ${amount(item.retained,item.code)} ${item.code}</span>`:''}
    </span><span class="arrow" aria-hidden="true">›</span></button>`).join('')}</details>`
 }
 function reportBody(result,previous){
  const {count,days,timed,minutes,currencies,unsettled}=result
  const remaining=[result.today?'今天还有 '+result.today+' 单未结束':'',result.future?result.future+' 单待出行':''].filter(Boolean).join('，')
  const waiting=remaining?`<p class="meta">${remaining}，暂不计入。</p>`:''
  if(!count&&!result.cancelled)return `<div class="monthly-empty">${icon('leaf',30)}<h3>这个月还没有过往行程</h3>${waiting}
   <p class="sub">已结束或日期已过的行程会自动汇总在这里。</p></div>`
  return `<div class="monthly-stats">
   <div><span>陪同记录</span><strong>${count} 单</strong><small>共 ${days} 天</small></div>
   <div><span>实际计费时长</span><strong>${timed?durationLabel(minutes):'暂无记录'}</strong><small>${timed?timed+' 单已确认':'仅统计已确认时长'}</small></div>
  </div>
  <p class="meta">按当地日期汇总已结束或日期已过的行程。服务费含待收金额。${result.cancelled?'取消后确认保留的定金计入原行程月份。':''}</p>${waiting}
  ${currencies.map(group=>currencySection(group,previous,result.balances[group.code])).join('')}
  ${outstanding(unsettled)}${cancellations(result.cancelled)}
  <details class="monthly-note optional"><summary>月报怎么算？</summary>
   <p class="sub">按币种分别计算。服务费含已确认的延长费和待收金额，加上取消行程保留的定金，再扣除陪同期间的个人支出。抵扣的定金、退给客人的钱和代客垫付不另计收入。</p>
   <p class="sub">待收和待退按行程月份核对，包含双方约好的垫付。费用未确认或定金未处理时，先不合计这一单的尾款。</p>
   <p class="sub">每单记一次，同一天的多单合计一天。时长只统计按小时收费且已确认的分钟数。一口价和档期预留时间不计入时长。</p>
  </details>
  ${count?`<button type="button" class="secondary wide" id="monthlyCard">${icon('share')}生成不含金额的月度小卡</button>`:''}`
 }

 // 手机唤醒后只重算正在看的月份。旧小卡的出勤数可能已经变动，回到同月让用户重新核对。
 function activeMonth(){
  if(!sheet.open)return ''
  return sheet.querySelector('#monthlySelect')?.value||sheet.querySelector('#monthlyBack')?.dataset.month||''
 }

 function verified(){
  const note=sheet.querySelector('#monthlyWarning')
  if(note)note.remove()
 }
 function open(returnMonth,restoreCard=false,warning=''){
  if(!account){signInForHistory('bills');return}
  const notice=warning?`<div class="tip amber sub" id="monthlyWarning" role="status">${escapeText(warning)}
   <button type="button" class="text" data-do="monthlyRetry">重新核对</button></div>`:''
  const trips=db.trips.filter(t=>!isDemo(t.id))
  const current=today().slice(0,7)
  const months=[...new Set([current,...trips.map(t=>t.date.slice(0,7))])].sort().reverse()
  modal('收入月报',`${notice}<div class="monthly-nav">
   <button type="button" class="text" id="monthlyPrev">上月</button>
   <select aria-label="月报月份" id="monthlySelect"></select>
   <button type="button" class="text" id="monthlyNext">下月</button>
  </div><div id="monthlyBody" aria-live="polite"></div>`)
  const prev=get('#monthlyPrev'),next=get('#monthlyNext'),select=get('#monthlySelect')
  function draw(month){
   const now=Date.now()
   const result=summarize(trips,month,now)
   const previous=summarize(trips,shift(month,-1),now)
   const choices=months.includes(month)?months:[...months,month].sort().reverse()
   select.innerHTML=choices.map(m=>`<option value="${m}">${label(m)}</option>`).join('')
   select.value=month
   prev.disabled=month<=months.at(-1)
   next.disabled=month>=months[0]
   get('#monthlyBody').innerHTML=reportBody(result,previous)
   if(result.count)get('#monthlyCard').onclick=()=>{
    const message=warning&&sheet.querySelector('#monthlyWarning')?warning:''
    card(result,()=>open(month,false,message))
   }
   sheet.scrollTop=0
   return result
  }
  prev.onclick=()=>draw(shift(select.value,-1))
  next.onclick=()=>draw(shift(select.value,1))
  select.onchange=()=>draw(select.value)
  const result=draw(returnMonth||filters.bills.month||current)
  if(restoreCard&&result.count)card(result,()=>open(result.month))
  if(!returnMonth)recordUse('month_report')
 }

 // 分享只取月份和汇总的单数、天数。账单、个人介绍和客人信息都不传入画布。
 function card({month,count,days},back){
  const title=label(month)
  const alt=title+'陪同小记，'+count+' 次陪同，'+days+' 天出行'
  modal('月度小卡',`<div class="poster-shelf"><canvas class="preview-img" id="monthlyImage" width="1080" height="1440" role="img" aria-label="${alt}"></canvas>
   ${pictureControls()}<button type="button" class="text wide" id="monthlyBack" data-month="${escapeText(month)}">返回月报</button></div>`)
  get('#monthlyBack').onclick=back
  const canvas=get('#monthlyImage'),ctx=canvas.getContext('2d'),image=new Image()
  function draw(){
   if(!canvas.isConnected)return
   ctx.fillStyle='#fff9ec';ctx.fillRect(0,0,1080,1440)
   if(image.naturalWidth){
    const width=640*image.naturalWidth/image.naturalHeight
    ctx.drawImage(image,(1080-width)*.9,0,width,640)
   }
   ctx.fillStyle='#165943'
   ctx.font='600 42px sans-serif';ctx.fillText(title,72,742)
   ctx.font='bold 91px serif';ctx.fillText('我的陪同小记',68,870)
   ctx.fillStyle='#e5efdf';ctx.fillRect(72,935,936,185)
   ctx.fillStyle='#143e36';ctx.font='bold 62px sans-serif';ctx.textAlign='center'
   ctx.fillText(days+' 天出行',310,1048,405)
   ctx.fillText(count+' 次陪同',770,1048,405)
   ctx.textAlign='left';ctx.fillStyle='#456357';ctx.font='46px serif'
   ctx.fillText('谢谢每次相遇，也谢谢认真带路的自己。',72,1240,936)
   ctx.fillStyle='#17614e';ctx.font='600 38px serif';ctx.fillText('带路手帖',72,1360)
   presentPicture(canvas,'陪同小记-'+month+'.png')
  }
  image.onload=draw;image.onerror=draw;image.src='walk.webp'
 }
 return {open,activeMonth,verified,summarize,shift}
})()

function showMonthlyReport(month=''){
 if(!account)return signInForHistory('bills')
 return verifyLedger('month',month)
}
if(typeof module!=='undefined')module.exports=Monthly
