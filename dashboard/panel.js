'use strict'
const apiBase=new URL('.',document.currentScript.src)
const get=id=>document.getElementById(id)
const symbols={
 chart:'M3 3v18h18M7 15l4-5 4 3 6-8',
 mail:'M3 5h18v14H3zM3 6l9 7 9-7',
 refresh:'M20 10a8 8 0 1 0 0 5M20 4v6h-6',
 exit:'M11 4H4v16h7M9 12h12m-5-5 5 5-5 5',
 right:'M5 12h14m-6-6 6 6-6 6',
 left:'M19 12H5m6-6-6 6 6 6',
 people:'M15 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 20c0-8 16-8 16 0M18 5a4 4 0 0 1 0 7m0 2c3 1 4 3 4 6',
 plus:'M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M2 20c0-8 14-8 14 0M19 6v6m-3-3h6',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 week:'M3 5h18v16H3zM3 10h18M7 3v4m10-4v4m-9 8 3 3 5-5',
 loop:'M18 7a8 8 0 0 0-14 4M6 17a8 8 0 0 0 14-4M18 2v5h-5M6 22v-5h5',
 spark:'M11 3c-1 6-2 8-8 9 6 1 7 3 8 9 1-6 2-8 8-9-6-1-7-3-8-9M20 3v5m-2.5-2.5h5',
 close:'M6 6l12 12M6 18 18 6'
}
const categories={idea:'功能建议',bug:'遇到问题',praise:'喜欢的功能',other:'其他'}
const statuses={new:'待处理',doing:'处理中',done:'已处理'}
const names={trip:'行程记录',schedule:'档期管理',bill:'记账结算',poster:'生成可约卡',returncard:'生成回程卡',share:'分享预览'}
const escapeText=text=>String(text??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))
const count=value=>Number(value).toLocaleString('zh-CN')
const shortDate=day=>Number(day.slice(5,7))+'/'+Number(day.slice(8,10))
const formatTime=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
const source=item=>(item.member?'登录用户':'访客')+' · '+formatTime.format(new Date(item.createdAt))
let filter='all',page=1,editing=null,busy=false,timer

function icon(name,size=19){
 return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="${symbols[name]}"/></svg>`
}
document.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon)})

function tell(message){
 clearTimeout(timer)
 get('notice').textContent=message
 timer=setTimeout(()=>{get('notice').textContent=''},3000)
}

async function api(route,data){
 let response
 try{
  response=await fetch(new URL(route,apiBase),{
   method:data?'POST':'GET',credentials:'same-origin',cache:'no-store',
   headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined,
   signal:AbortSignal.timeout(20000)
  })
 }catch{throw Error('暂时连不上后台，请检查网络后重试。')}
 const result=await response.json().catch(()=>null)
 if(!response.ok||!result)throw Object.assign(Error(result?.error||'暂时无法读取数据，请稍后重试。'),{status:response.status})
 return result
}

function showLogin(message=''){
 get('editor').close()
 get('signIn').hidden=false
 for(const id of ['overview','messages','actions','tabs'])get(id).hidden=true
 get('area').hidden=false
 get('password').value=''
 get('loginError').textContent=message
 get('letters').replaceChildren()
 get('original').textContent=''
 get('reply').value=''
 editing=null
 filter='all'
 page=1
}

function showPage(inbox){
 get('signIn').hidden=get('area').hidden=true
 get('actions').hidden=get('tabs').hidden=false
 get('overview').hidden=inbox
 get('messages').hidden=!inbox
 get(inbox?'home':'inbox').removeAttribute('aria-current')
 get(inbox?'inbox':'home').setAttribute('aria-current','page')
}

// 同一时刻只发送一个操作，避免延迟的旧结果覆盖新筛选或退出状态。
async function run(task,initial=false){
 if(busy)return
 busy=true
 const buttons=Array.from(document.querySelectorAll('button:not(:disabled)'))
 buttons.forEach(button=>button.disabled=true)
 for(const id of ['error','editError','loginError'])get(id).textContent=''
 document.body.setAttribute('aria-busy','true')
 try{await task()}
 catch(error){
  if(error.status===401||initial){
   const expired=error.status===401&&get('signIn').hidden
   showLogin(expired?(initial?'':'登录已过期，请重新登录。'):error.message)
  }else if(get('editor').open){
   get('editError').textContent=error.status===409?'这条反馈已被更新。请先保留你的回复，关闭后刷新，再检查新内容。':error.message
  }else if(!get('signIn').hidden) get('loginError').textContent=error.message
  else{
   get('error').textContent=error.message
   get('error').scrollIntoView({block:'nearest'})
  }
 }finally{
  buttons.forEach(button=>button.disabled=false)
  get('prev').disabled=page<=1
  get('next').disabled=get('next').dataset.more!=='true'
  get('loading').hidden=true
  document.body.removeAttribute('aria-busy')
  busy=false
 }
}

function measure(title,total,value,key){
 const ratio=total?Math.round(value/total*1000)/10+'%':'待观察'
 return `<div class="measure ${key}">
  <span>${title}</span><span class="note">${total?count(value)+' / '+count(total)+' 人':''}</span><b>${ratio}</b>
  <progress aria-label="${title}" value="${Number(value)}" max="${Number(total)||1}"></progress></div>`
}

function renderOverview(data){
 for(const id of ['total','newToday','activeToday','activeWeek'])get(id).textContent=count(data[id])
 get('date').textContent=data.today.replaceAll('-','.')+' · 日本时间'
 get('guestToday').textContent='今日 '+count(data.trend.at(-1).guests)+' 个浏览器'
 get('guestWeek').innerHTML=data.trend.slice(-7).map(row=>`
  <div><dt>${shortDate(row.day)}</dt><dd>${count(row.guests)}</dd></div>`).join('')
 get('pending').hidden=!data.pending
 get('pending').textContent=data.pending>99?'99+':count(data.pending)
 get('pending').setAttribute('aria-label',count(data.pending)+' 条待处理')
 get('retention').innerHTML=data.retention.map(row=>`
  <div class="period">
   <div class="row between"><h3>第 ${Number(row.offset)+1} 天</h3><span class="note">${count(row.eligible)} 人可观察</span></div>
   ${measure('回访',row.eligible,row.returned,'returned')}
   ${measure('实际使用',row.eligible,row.used,'used')}
  </div>`).join('')
 get('repeatWeek').textContent=data.usedWeek
  ? '近 7 天，'+count(data.usedWeek)+' 人用过下方功能，其中 '+count(data.repeatWeek)+' 人在至少两天用过。'
  : '近 7 天还没有使用功能的记录。'
 const features=data.features.slice().sort((a,b)=>b.users-a.users)
 const max=Math.max(1,...features.map(row=>row.users))
 get('features').innerHTML=features.map(row=>`
  <div class="feature"><span>${escapeText(names[row.key])}</span>
   <progress max="${max}" value="${Number(row.users)}" aria-label="${escapeText(names[row.key])}"></progress>
   <b>${count(row.users)}</b></div>`).join('')
 renderTrend(data.trend)
}

function renderTrend(rows){
 const top=Math.max(0,...rows.flatMap(row=>[row.registered,row.active,row.used]))
 const max=Math.max(2,Math.ceil(top/2)*2)
 const series=[['active','#185f4c','活跃'],['used','#bd7729','实际使用'],['registered','#6a82a2','新注册']]
 const lines=series.map(([key,color],index)=>{
  const points=rows.map((row,i)=>`${i*100/Math.max(1,rows.length-1)},${100-row[key]*100/max}`)
  return `<polyline points="${points.join(' ')}" vector-effect="non-scaling-stroke" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-dasharray="${['none','6 3','2 4'][index]}"/>`
 }).join('')
 const dates=rows.filter((row,i)=>i===0||i===rows.length-1||i===4||i===9)
 const graph=top?`
  <div class="plot" aria-hidden="true">
   <div class="ticks"><span>${count(max)}</span><span>${count(max/2)}</span><span>0</span></div>
   <svg viewBox="0 0 100 100" preserveAspectRatio="none">
    <path d="M0 0h100M0 50h100M0 100h100" stroke="#dbe4de" vector-effect="non-scaling-stroke"/>${lines}
   </svg>
  </div>
  <div class="dates" aria-hidden="true">${dates.map(row=>`<span>${shortDate(row.day)}</span>`).join('')}</div>`:
  '<p class="empty">近 14 天还没有使用记录</p>'
 get('trend').innerHTML=`
  <div class="legend">${series.map(([key,color,label])=>`<span class="${key}">${label}</span>`).join('')}</div>
  ${graph}
  <details><summary>查看每天的人数</summary>
   <table aria-label="每日趋势"><thead><tr><th>日期</th><th>活跃</th><th>实际使用</th><th>新注册</th></tr></thead>
   <tbody>${rows.slice().reverse().map(row=>`<tr><td>${shortDate(row.day)}</td><td>${count(row.active)}</td><td>${count(row.used)}</td><td>${count(row.registered)}</td></tr>`).join('')}</tbody></table>
  </details>`
}

async function overview(){
 renderOverview(await api('overview'))
 showPage(false)
}

async function inbox(status=filter,number=page){
 const result=await api(`feedback?status=${status}&page=${number}`)
 if(number>1&&!result.items.length)return inbox(status,number-1)
 filter=status
 page=Number(result.page)
 for(const button of document.querySelectorAll('[data-filter]'))button.setAttribute('aria-pressed',String(filter===button.dataset.filter))
 get('letters').innerHTML=result.items.map(item=>`
  <article class="card">
   <div class="row letterTop"><h3>${escapeText(categories[item.category])}</h3>
    <span class="tag ${escapeText(item.status)}">${escapeText(statuses[item.status])}</span><span class="sub">${escapeText(source(item))}</span>
   </div>
   <p class="letter" dir="auto">${escapeText(item.message)}</p>
   ${item.member&&item.reply?`<p class="reply" dir="auto"><b>已回复</b>${escapeText(item.reply)}</p>`:''}
   <div class="row between"><span class="note">${item.member?'可在手帖内回复':'访客反馈，仅更新状态'}</span><button class="outline">处理反馈${icon('right',16)}</button></div>
  </article>`).join('')||`<div class="card empty"><i>${icon('mail',34)}</i>${filter==='all'?'暂时还没有收到反馈':'暂时没有「'+statuses[filter]+'」的反馈'}</div>`
 get('letters').querySelectorAll('button').forEach((button,index)=>button.onclick=()=>openEditor(result.items[index]))
 get('prev').disabled=page<=1
 get('next').dataset.more=String(result.hasMore)
 get('next').disabled=!result.hasMore
 get('page').textContent='第 '+page+' 页'
 get('paging').hidden=page===1&&!result.hasMore
 showPage(true)
}

function openEditor(item){
 editing=item
 get('source').textContent=categories[item.category]+' · '+source(item)
 get('original').textContent=item.message
 get('status').value=item.status
 get('reply').value=item.member?item.reply||'':''
 get('reply').oninput()
 get('member').hidden=!item.member
 get('guest').hidden=item.member
 get('editError').textContent=''
 get('editor').showModal()
 get('editor').scrollTop=0
}

get('login').onsubmit=event=>{
 event.preventDefault()
 const password=get('password').value
 get('password').value=''
 run(async()=>{await api('login',{password});await overview()})
}
get('logout').onclick=()=>run(async()=>{await api('logout',{});showLogin();tell('已退出后台')})
get('home').onclick=()=>run(overview)
get('inbox').onclick=()=>run(()=>inbox())
get('refresh').onclick=()=>run(async()=>{
 const inMessages=!get('messages').hidden
 renderOverview(await api('overview'))
 if(inMessages)await inbox()
 tell('已刷新')
})
for(const button of document.querySelectorAll('[data-filter]'))button.onclick=()=>run(()=>inbox(button.dataset.filter,1))
function changePage(number){
 run(async()=>{await inbox(filter,number);window.scrollTo(0,0)})
}
get('prev').onclick=()=>changePage(page-1)
get('next').onclick=()=>changePage(page+1)
get('reply').oninput=()=>{get('length').textContent=get('reply').value.length+' / 500'}
get('cancel').onclick=get('close').onclick=()=>get('editor').close()
get('editor').oncancel=event=>{if(busy)event.preventDefault()}
get('editForm').onsubmit=event=>{
 event.preventDefault()
 const {id,updatedAt,member}=editing
 const status=get('status').value
 const reply=member?get('reply').value.trim():''
 run(async()=>{
  await api('update',{id,status,reply,updatedAt})
  get('editor').close()
  tell('反馈已更新')
  await inbox()
  renderOverview(await api('overview'))
 })
}

window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()})
run(overview,true)
