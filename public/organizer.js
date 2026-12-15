'use strict'

function welcomeAction(key,symbol,title,note){
 return btn(key,`<span class="welcome-symbol">${icon(symbol,23)}</span><span><strong>${title}</strong><small>${note}</small></span><span class="arrow" aria-hidden="true">›</span>`,'welcome-action')
}

function currencyNote(){
 return '<p hidden class="meta" id="currencyNote">已切换币种，请重新填写金额。不会自动换算。</p>'
}

function placesReused(template,route){
 const chosen=new Set(route.split('\n').map(title=>title.trim()))
 return template.some(place=>chosen.has(place))
}

// 只记约定。实收金额必须由用户在每笔行程上单独填写。
function workSettings(data,terms,hours,deposit){
 const {billing,hourlyRate}=terms
 const price=billing==='fixed'&&!terms.pricePending?terms.price:null
 return Book.checkDefaults({...hours,billing,currency:data.currency,hourlyRate,price,deposit,plan:data.depositPlan},data.currency)
}
function defaultsEditor(callback,cityFirst=false){
 const current=db,settings=db.defaults
 let saved=false
 const minutes=(title,key,max)=>field(title,key,settings[key],'number',`required step="1" min="${key==='minMinutes'?1:0}" max="${max}" inputmode="numeric"`)
 const city=`<details class="optional" ${cityFirst?'open':''}><summary id="regionTitle">常用城市</summary><div class="fields">${regionFields(db.region)}</div></details>`
 const fees=`${pricingFields(null)}${currencyNote()}
 ${amountField('常用定金','deposit',settings.deposit??'',settings.currency).replace('required ','placeholder="可不填" ')}
 ${depositPlan(settings.plan)}<p class="meta">常用定金只作提示，每次收到后再手动填入。</p>`
 const hoursSection=`<section class="fields working-hours"><h3>通常可接单的时间</h3>
 ${timing(settings.start,settings.end)}
 <div class="two">${minutes('最短时长（分钟）','minMinutes',1439)}${minutes('前后预留（分钟）','buffer',360)}</div>
 <p class="meta">推荐空档时会给已有安排留出路程。可以在制卡或回复前再挑选。</p></section>`
 // 从档期选择器进入时先显示时间，其他入口沿用原顺序。
 const sections=callback
  ? `${hoursSection}${city}<details class="optional"><summary>收费和定金</summary><div class="fields">${fees}</div></details>`
  : `${city}<section class="fields"><h3>收费和定金</h3>${fees}</section>${hoursSection}`
 form('常用设置',`<p class="sub">只用于新安排、可约卡和档期回复，不改动原有行程。</p>${sections}`,'保存设置',data=>{
  if(!data.city)return '请填写常用城市。'
  const hours={start:min(data.start),end:min(data.end),minMinutes:Number(data.minMinutes),buffer:Number(data.buffer)}
  try{db.defaults=workSettings(data,priceFrom(data),hours,Number(data.deposit)||null)}
  catch(error){return error.message}
  if(db.region.zone!==data.zone)day=today({zone:data.zone})
  db.region=regionFrom(data)
  saved=true
  changed(callback?'':'常用设置已更新')
 })
 sheet.querySelector('form').id='defaultsForm'
 wireRegion()
 wirePricing(null)
 if(callback)sheet.addEventListener('close',()=>{
  if(db===current&&!sheet.open)callback(saved)
 },{once:true})
}

// 在行程中只取地点名，收藏备注永不进入客人的行程单。
function favoritePicker(){
 if(!db.favorites.length)return ''
 return `<label class="favorite-picker">从收藏中添加<select id="favoritePicker"><option value="">选择一个地点</option>${db.favorites.map(item=>`<option value="${item.id}">${escapeText(item.city)} · ${escapeText(item.title)}</option>`).join('')}</select></label>`
}
function wireFavoritePicker(target){
 const picker=get('#favoritePicker')
 if(!picker)return
 const input=sheet.querySelector('form').elements[target]
 picker.onchange=()=>{
  const place=db.favorites.find(item=>item.id===picker.value)
  picker.value=''
  if(!place)return
  const existing=input.value.trimEnd()
  if(target==='route'&&existing.split('\n').some(title=>title.trim()===place.title)){
   dataError('这条路线已有该地点。')
   return
  }
  const value=target==='route'&&existing?existing+'\n'+place.title:place.title
  if(value.length>input.maxLength){dataError('路线较长，请先精简一些地点。');return}
  sheet.querySelector('.err').textContent=''
  input.value=value
  input.scrollTop=input.scrollHeight
  input.dispatchEvent(new Event('input',{bubbles:true}))
 }
}
function favoriteIssue(place,except){
 if(!place.title||!place.city)return '请填写地点和城市。'
 if(place.title.length>60||place.city.length>32||/[\r\n]/.test(place.title+place.city))return '请用单行填写，地点名不超过 60 字，城市不超过 32 字。'
 if(place.note.length>200)return '私人备注最多 200 字。'
 if(db.favorites.length>=10000&&!except)return '收藏已达上限，请先整理已有地点。'
 if(db.favorites.some(other=>other!==except&&Book.favoriteKey(other)===Book.favoriteKey(place)))return '这个城市已有同名收藏。'
}
function favoriteList(query=''){
 modal('我的收藏地点',`<div class="row favorite-search"><input id="favoriteSearch" type="search" aria-label="搜索收藏" placeholder="搜地点、城市或备注" maxlength="80" value="${escapeText(query)}">${btn('addFavorite','收藏地点','secondary','plus')}</div>
 <p class="meta">私人备注仅自己可见。添加到路线时只使用地点名称。</p>
 <div id="favoriteRows" aria-live="polite"></div>`)
 const search=get('#favoriteSearch')
 function draw(){
  const key=search.value.trim().toLowerCase()
  const found=db.favorites.filter(item=>[item.title,item.city,item.note].some(value=>value.toLowerCase().includes(key)))
  get('#favoriteRows').innerHTML=found.map(item=>
   `<button type="button" class="favorite-item" data-do="favorite:${item.id}"><span class="fit"><strong>${escapeText(item.title)}</strong><small>${escapeText(item.city)}${item.note?' · '+escapeText(item.note):''}</small></span>${icon('edit',17)}</button>`
  ).join('')||`<p class="tip">${key?'没找到这个地点。':'把喜欢的店、休息点或雨天去处存起来。新建行程或加地点时可以直接选用。'}</p>`
 }
 search.oninput=draw
 draw()
}
function favoriteEditor(item){
 const query=get('#favoriteSearch')?.value||''
 form(item?'编辑收藏':'收藏地点',
  field('地点名称','title',item?.title||'','text','required maxlength="60" placeholder="例如 伊东屋"')+
  field('城市','city',item?.city||db.region.city,'text','required maxlength="32"')+
  box('私人备注（可选）','note',item?.note||'')+
  (item?btn('removeFavorite:'+item.id,'移除收藏','text'):''),
  '保存收藏',data=>{
   const issue=favoriteIssue(data,item)
   if(issue)return issue
   if(item)Object.assign(item,data)
   else db.favorites.unshift({id:getId(),...data})
   save('favorite')
   if(!account&&!storageOk){sheet.close();tell(guestWarning());return}
   favoriteList()
  },btn('favorites','返回','plain'))
 sheet.querySelector('[data-do="favorites"]').onclick=event=>{event.stopPropagation();favoriteList(query)}
}
function removeFavorite(item){
 form('移除收藏？',`<p>「${escapeText(item.title)}」将从收藏中移除，已安排的路线保持不变。</p>`,'确认移除',()=>{
  db.favorites=db.favorites.filter(entry=>entry!==item)
  save()
  if(!account&&!storageOk){sheet.close();tell(guestWarning());return}
  favoriteList()
 },btn('favorites','先留着','plain'))
}
