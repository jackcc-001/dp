'use strict'

const QuickBill=(()=>{
 function menu(t){
  const deposit=t.deposit.amount?btn('tab:bill','去账单核对定金','text wide','heart'):btn('editDeposit','收到定金，单独记','text wide','heart')
  modal('记一笔',`<div class="quick-entry">
   <p class="sub">${escapeText(t.title)} · ${unit(t.region.currency)}</p>
   ${welcomeAction('expense','bill','客人报销','代客垫付，会列入客人账单')}
   ${welcomeAction('own','lock','自己花','只记自己的支出，客人看不到')}
   ${welcomeAction('receive','plus','收到款项','普通收款，不含定金')}
   ${deposit}</div>`)
 }

 // 沿用旧手帖的普通收款累计额。单笔录入仅增加一次，定金的处理记录始终独立。
 function receivedTotal(currency,previous,raw,replace){
  const amount=Number(raw)
  if(!String(raw).trim()||!replace&&amount===0)throw Error('请填写本次实际收到的金额。')
  const scale=10**Book.digits(currency)
  const minor=Math.round(amount*scale)
  if(!Number.isFinite(amount)||amount<0||minor/scale!==amount)throw Error('请核对金额和币种允许的小数位数。')
  const total=(minor+(replace?0:Math.round(previous*scale)))/scale
  if(total>9999999)throw Error('累计收款超过上限，请核对金额。')
  return total
 }

 function payment(t,replace=false){
  const previous=t.paid,currency=t.region.currency
  const title=replace?'修改累计收款':'记本次收款'
  const alt=replace?btn('receive','返回','plain'):previous?btn('paid','改累计额','plain'):''
  const note=replace?'保存后覆盖原累计额。普通退款后可改成实际留下的金额。':'只填这次新收到的金额。'
  form(title,`<p class="tip">普通收款累计 ${money(previous,t)}。${note}定金与已抵扣金额都不用填。</p>`+
   amountField(replace?'新的累计收款':'本次收到','paid',replace?previous:'',currency)+
   '<p class="sub" id="receivedPreview" role="status"></p>',replace?'更新累计额':'记入收款',data=>{
    if(t.paid!==previous)return '累计收款已变化，请重新打开核对。'
    try{t.paid=receivedTotal(currency,previous,data.paid,replace)}
    catch(error){return error.message}
    changed('普通收款累计 '+money(t.paid,t),false,'bill')
   },alt)
  const input=get('[name=paid]'),preview=get('#receivedPreview')
  if(!replace)input.min=input.step
  input.oninput=()=>{
   if(input.value===''){preview.textContent='';return}
   try{
    const total=receivedTotal(currency,previous,input.value,replace)
    const {due}=Book.totals({...t,paid:total})
    preview.textContent='保存后累计 '+money(total,t)+(due<0?'，多收 '+money(-due,t)+'，请核对。':'。')
   }catch(error){preview.textContent=error.message}
  }
  input.oninput()
 }

 // 和账单共用同一份计算。只列已经确认的费用，不预扣未处理的定金。
 function review(t){
  const {fee,advanced,pending,due}=Book.totals(t)
  const dep=t.deposit
  const row=(title,value,style='')=>`<div class="${style}"><dt>${title}</dt><dd>${value}</dd></div>`
  const rows=[]
  if(t.billing==='hourly')rows.push(row('计费时长',t.billedMinutes===null?'待确认':durationLabel(t.billedMinutes)))
  const label=t.extras.length?'服务费（含延长）':t.billing==='fixed'?'一口价':'服务费'
  rows.push(row(label,fee===null?(t.billing==='hourly'&&t.hourlyRate===null?'待填时薪':'待确认'):money(fee,t)),
   row('代客垫付',money(advanced,t)),row('已收款（不含定金）',money(t.paid,t)))
  if(dep.applied)rows.push(row('定金已抵扣',money(dep.applied,t)))
  if(dep.returned)rows.push(row('定金已退还',money(dep.returned,t)))
  if(pending)rows.push(row('定金待处理',money(pending,t),'unsettled'))
  if(due===null)rows.push(row('尾款','确认服务费后计算','balance'))
  else if(due===0)rows.push(row('费用',pending?'已清，定金另计':'已结清','balance'))
  else rows.push(row((pending?'处理定金前':'')+(due>0?'待收':'待退'),money(Math.abs(due),t),'balance'))
  return `<section class="farewell-bill" aria-label="本单费用">
   <div class="row"><h3>本单费用</h3>${btn('tab:bill','核对账单','text','bill')}</div>
   <dl>${rows.join('')}</dl>
   ${pending?`<p class="sub">定金约好${planName(dep.plan)}，处理后再确认余额。</p>`:''}
  </section>`
 }

 return {menu,payment,review}
})()
