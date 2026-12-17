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
function defaultsEditor(callback,cityFirst=false,pricingFirst=false){
 const current=db,settings=db.defaults
 let saved=false
 const minutes=(title,key,min,max,extra='')=>field(title,key,settings[key],'number',`required step="1" min="${min}" max="${max}" inputmode="numeric" autocomplete="off" ${extra}`)
 const city=`<details class="optional" ${cityFirst?'open':''}><summary id="regionTitle">常用城市</summary><div class="fields">${regionFields(db.region)}</div></details>`
 const fees=`${pricingFields(null)}${currencyNote()}
 ${amountField('常用定金','deposit',settings.deposit??'',settings.currency).replace('required ','placeholder="可不填" ')}
 ${depositPlan(settings.plan)}<p class="meta">常用定金只作提示，每次收到后再手动填入。</p>`
 const hoursSection=`<section class="fields working-hours"><h3>通常可接单的时间</h3>
 ${timing(settings.start,settings.end)}
 <div class="two">${minutes('最短时长（分钟）','minMinutes',1,1439,'aria-describedby="minimumHint"')}${minutes('前后预留（分钟）','buffer',0,360)}</div>
 <p class="meta"><strong id="minimumHint" role="status"></strong><br>推荐空档时会给已有安排留出路程。</p></section>`
 // 从档期选择器进入时先显示时间，其他入口沿用原顺序。
 const sections=callback&&!pricingFirst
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
 const node=sheet.querySelector('form')
 node.id='defaultsForm'
 const minimum=node.elements.minMinutes,hint=node.querySelector('#minimumHint')
 // 仅打开时用本手帖的值初始化。编辑期间只更新说明，保存前不改手帖。
 minimum.value=String(settings.minMinutes)
 minimum.oninput=()=>{
  const label=minimum.validity.valid?durationLabel(minimum.valueAsNumber)+'起约 · ':''
  hint.textContent=label+'可约卡和档期回复共用'
 }
 minimum.oninput()
 wireRegion()
 wirePricing(null)
 if(callback)sheet.addEventListener('close',()=>{
  if(db===current&&!sheet.open)callback(saved)
 },{once:true})
}

// 在行程中只取地点名，收藏备注永不进入客人的行程单。
function favoritePicker(mode){
 if(!db.favorites.length)return ''
 const meeting=mode==='meet'
 const places=[...db.favorites].sort((a,b)=>Number(!!b.details?.pin)-Number(!!a.details?.pin))
 const label=meeting?'从收藏选碰面地点':'从收藏中添加'
 return `<select class="favorite-picker" id="${meeting?'meetPicker':'favoritePicker'}" aria-label="${label}"><option value="">${label}</option>${places.map(item=>`<option value="${item.id}">${item.details?.pin?'★ ':''}${escapeText(item.city)} · ${escapeText(item.title)}</option>`).join('')}</select>`
}
function wireFavoritePicker(target,mode){
 const picker=get(mode==='meet'?'#meetPicker':'#favoritePicker')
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
function matchingFavorites(places,{query='',category='',tag='',filter=''}){
 const words=query.trim().normalize('NFKC').toLowerCase().split(/\s+/)
 return places.filter(place=>{
  const details=place.details||{}
  if(filter==='pin'&&!details.pin||filter==='photo'&&!details.photoId)return false
  if(category&&details.category!==category||tag&&!details.tags?.includes(tag))return false
  const text=[place.city,place.title,place.note,details.category,details.address,...(details.tags||[])].join(' ').normalize('NFKC').toLowerCase()
  return words.every(word=>text.includes(word))
 }).sort((a,b)=>Number(!!b.details?.pin)-Number(!!a.details?.pin))
}
function favoriteList(state={}){
 const options=(list,value)=>list.map(x=>`<option ${value===x?'selected':''}>${x}</option>`).join('')
 modal('我的收藏地点',`<div class="row favorite-search"><input id="favoriteSearch" type="search" aria-label="在我的收藏中搜索" placeholder="在我的收藏中搜索" maxlength="80" value="${escapeText(state.query)}"><button type="button" id="newPlace" class="primary">${icon('plus',17)}收藏地点</button></div>
 <div class="place-filters" ${db.favorites.length?'':'hidden'}>
  <select aria-label="收藏范围" id="placeFilter"><option value="">全部收藏</option><option value="pin">常用</option><option value="photo">有照片</option></select>
  <select aria-label="筛选分类" id="placeCategory"><option value="">全部分类</option>${options(Book.categories,state.category)}</select>
  <select aria-label="筛选标签" id="placeTag"><option value="">全部标签</option>${options(Book.placeTags,state.tag)}</select>
 </div>
 <div id="placeCount" class="meta" role="status"></div><div id="favoriteRows"></div>`)
 const search=get('#favoriteSearch'),rows=get('#favoriteRows')
 const filter=get('#placeFilter'),category=get('#placeCategory'),tag=get('#placeTag')
 filter.value=state.filter||''
 get('#newPlace').onclick=()=>favoriteEditor(null,state)
 function draw(){
  Object.assign(state,{query:search.value,category:category.value,tag:tag.value,filter:filter.value})
  const found=matchingFavorites(db.favorites,state)
  get('#placeCount').textContent=db.favorites.length?`${found.length} 个地点 · 只有地点名会加入行程`:''
  rows.innerHTML=found.slice(0,state.limit||20).map((item,i)=>{
   const {photoId,pin,address,tags=[],category}=item.details||{}
   const caption=[item.city,category].filter(Boolean).join(' · ')
   return `<article class="saved-place" data-index="${i}">
    <div class="row place-line">
     ${photoId?`<button class="place-thumb" data-op="view" aria-label="查看${escapeText(item.title)}照片"><img data-photo="${photoId}" alt="照片"></button>`:''}
     <button type="button" class="fit place-name" data-op="edit"><strong>${pin?'<span class="pin-badge">常用</span>':''}${escapeText(item.title)}</strong><small>${escapeText(caption)}</small></button>
     <button class="text" data-op="edit" aria-label="编辑${escapeText(item.title)}">${icon('edit',16)}编辑</button>
    </div>
    ${address?`<p class="place-address">${escapeText(address)}</p>`:''}
    ${tags.length?`<div class="place-tags">${tags.map(value=>`<span>${escapeText(value)}</span>`).join('')}</div>`:''}
    ${item.note?`<p class="place-note">${escapeText(item.note)}</p>`:''}
    <div class="place-tools">
     <button type="button" class="text" data-op="map">${icon('map',16)}地图</button>
     <button type="button" class="text" data-op="add">${icon('plus',16)}加入行程</button>
    </div></article>`
  }).join('')||(db.favorites.length?'<p class="tip">没有符合条件的地点。</p><button class="text wide" data-op="clear">清除筛选</button>':
    `<div class="place-empty">${icon('heart',32)}<h3>下次还想来这里</h3><p class="sub">拍下店面或入口，记下好找的路标。下次带客，按「雨天可去」「有座位」就能找到。</p><button class="secondary" data-op="new">收藏第一个地点</button></div>`)
  if(found.length>(state.limit||20))rows.insertAdjacentHTML('beforeend','<button type="button" class="text wide" data-op="more">再看一些</button>')
  FavoritePhotos.thumbnails(rows)
  rows.onclick=event=>{
   const target=event.target.closest('[data-op]')
   if(!target)return
   const op=target.dataset.op
   if(op==='more'){state.limit=(state.limit||20)+20;draw();return}
   if(op==='clear'){favoriteList();return}
   if(op==='new'){favoriteEditor(null,state);return}
   const item=found[+target.closest('article').dataset.index]
   state.scroll=sheet.scrollTop
   const back=()=>favoriteList(state)
   if(op==='view')viewPlacePhoto(item,back)
   if(op==='edit')favoriteEditor(item,state)
   if(op==='add')addFavoriteStop(item,back)
   if(op==='map'){
    const {city,title}=item
    const region=city===db.region.city?db.region:{}
    PlaceMaps.show({title,city,address:item.details?.address,zone:region.zone,map:region.map},back)
   }
  }
 }
 search.oninput=category.onchange=tag.onchange=filter.onchange=()=>{state.limit=20;state.scroll=0;draw()}
 draw()
 sheet.scrollTop=state.scroll||0
}
async function viewPlacePhoto(place,back){
 modal('地点照片',`<h3>${escapeText(place.title)}</h3><p class="meta" role="status" id="photoStatus">正在读取照片…</p>
  <img class="place-full" alt="地点照片" hidden>
  <div class="pair"><button type="button" class="plain" id="photoBack">返回收藏</button><a class="primary" download="收藏地点.jpg" hidden>保存照片</a></div>`)
 const note=get('#photoStatus'),img=sheet.querySelector('.place-full'),link=sheet.querySelector('a[download]')
 get('#photoBack').onclick=back
 try{
  const photo=await FavoritePhotos.read(place.details.photoId)
  if(!note.isConnected||!sheet.open)return
  img.src=link.href=photo
  img.hidden=link.hidden=false
  note.textContent='也可以长按照片保存。'
 }catch{note.textContent='照片暂时无法打开，请检查网络或在原设备查看。'}
}
// 只放入地点名称，不带入地点照片、地址、私人备注或客人信息。
function addFavoriteStop(place,back){
 const targets=allowed(db.trips).filter(t=>!isDemo(t.id)&&!Book.isPast(t))
  .sort((a,b)=>Number(b.id===db.id)-Number(a.id===db.id)||a.date.localeCompare(b.date)||a.start-b.start)
 const choices=targets.map(t=>[t.id,t.date+' '+time(t.start)+' · '+t.region.city+' · '+t.title])
 form('加入行程',`<h3>${escapeText(place.title)}</h3>`+
  (targets.length?selectField('选择行程','destination',choices,targets[0].id)+
    '<p class="meta" id="addPlaceTip"></p><button type="button" class="text" id="placeTrip">用这个地点新建行程</button>':
    '<p class="tip">还没有可添加的行程。新建时会用这里作为碰面地点。</p>'),
  targets.length?'添加到路线':'用这个地点新建行程',data=>{
   if(!targets.length){tripEditor(null,null,place);return}
   const t=targets.find(row=>row.id===data.destination)
   if(!t||Book.isPast(t))return '请重新选择未结束的行程。'
   if(t.stops.some(stop=>stop.title===place.title))return '这条路线已经有这个地点。'
   if(t.stops.length>=10000)return '路线已达上限，请先整理已有地点。'
   t.stops.push({title:place.title,text:''})
   changed('已加到「'+t.title+'」的路线末尾',false,'trip')
  },'<button type="button" id="addBack" class="plain">返回收藏</button>')
 get('#addBack').onclick=back
 if(targets.length){
  const pick=sheet.querySelector('form').elements.destination
  pick.onchange=()=>{
   const different=targets.find(t=>t.id===pick.value)?.region.city!==place.city
   get('#addPlaceTip').textContent=(different?'这处收藏在'+place.city+'，与行程城市不同，请核对。':'')+'加在路线末尾，只带入地点名。'
  }
  pick.onchange()
  get('#placeTrip').onclick=()=>tripEditor(null,null,place)
 }
}
// 只使用用户主动贴入的文字。搜索链接只带城市和地点名，粘贴原文不进表单数据。
function placeImportFields(){
 return `<section class="place-import">
  <div class="row"><label for="placePaste">粘贴填入</label>
   <a id="placeGoogle" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Google 地图搜索 <span aria-hidden="true">↗</span></a></div>
  <textarea id="placePaste" rows="2" autocomplete="off" aria-describedby="placePasteHint" placeholder="第一行粘贴地点名称&#10;第二行粘贴地址"></textarea>
  <p id="placePasteHint" class="meta" role="status"></p>
  <button id="placeReplace" type="button" class="secondary wide" hidden></button>
 </section>`
}
function wirePlaceImport(node){
 const {title,city,address}=node.elements
 const input=node.querySelector('#placePaste'),link=node.querySelector('#placeGoogle')
 const hint=node.querySelector('#placePasteHint'),replace=node.querySelector('#placeReplace')
 function updateLink(){
  const query=PlaceMaps.searchText({city:city.value,title:title.value})
  link.href=PlaceMaps.link('google',query)||'https://www.google.com/maps/'
 }
 const fields={title,address},labels={title:'名称',address:'地址'}
 function fill(overwrite){
  replace.hidden=true
  const text=input.value.trim()
  if(!text){hint.textContent='';return}
  if(text.length>2000){hint.textContent='内容太长了，请只保留地点名称和地址。';return}
  const place=PlaceMaps.parsePlaceText(text)
  const keys=Object.keys(fields).filter(key=>place[key])
  if(!keys.length){
   hint.textContent=/https?:\/\/|goo\.gl|g\.co\//i.test(text)?'无法从链接读取地点。请粘贴名称和地址文字，或在下方手填。':'没识别出地点，请分两行粘贴名称和地址，或在下方手填。'
   return
  }
  const long=keys.find(key=>place[key].length>fields[key].maxLength)
  if(long){
   hint.textContent=labels[long]+'超过 '+fields[long].maxLength+' 字，请精简后再填入。'
   return
  }
  const conflicts=keys.filter(key=>fields[key].value.trim()&&fields[key].value.trim()!==place[key])
  if(conflicts.length&&!overwrite){
   hint.textContent='和已填内容不同，核对后再替换。'
   replace.textContent='使用粘贴的'+keys.map(key=>labels[key]).join('和')
   replace.onclick=()=>fill(true)
   replace.hidden=false
   return
  }
  for(const key of keys)fields[key].value=place[key]
  updateLink()
  hint.textContent=keys.length===2?'已填入名称和地址，请核对城市后保存。':
   place.address?'已填入地址，请核对地点名称和城市。':'已填入名称，地址可以在下方补充。'
 }
 input.oninput=event=>{
  // 粘贴时直接识别。手动修正原文时等用户写完，避免只填入第一个字。
  if(input.value.trim()&&(event.isComposing||event.inputType?.startsWith('delete')||
     event.inputType==='insertLineBreak'||event.inputType==='insertText'&&event.data?.length===1)){
   hint.textContent=''
   replace.textContent='识别并填入'
   replace.onclick=()=>fill(false)
   replace.hidden=false
  }else fill(false)
 }
 title.oninput=city.oninput=updateLink
 updateLink()
}
function favoriteEditor(item,state={},seed={}){
 const {category,address,tags=[],pin,photoId}=item?.details||{}
 const back=()=>state?favoriteList(state):sheet.close()
 const presets=Book.categories.map(label=>[label,label])
 form(item?'编辑收藏':'收藏地点',
  (item?'':placeImportFields())+
  field('地点名称','title',item?.title||seed.title||'','text','required maxlength="60" placeholder="例如 银座三越"')+
  `<div class="two">${field('城市','city',item?.city||seed.city||db.region.city,'text','required maxlength="32"')}${selectField('分类','category',[['','未分类'],...presets],category)}</div>`+
  field('地址或入口（可选）','address',address,'text','maxlength="150" placeholder="可粘贴日文地址，用于地图搜索"')+
  FavoritePhotos.fields()+
  `<div><span class="meta">适合什么场合？可多选</span><div class="place-pills">${Book.placeTags.map(tag=>`<label><input type="checkbox" value="${tag}" ${tags.includes(tag)?'checked':''}><span>${tag}</span></label>`).join('')}</div></div>`+
  box('私人备注（可选）','note',item?.note||'').replace('rows="3"','rows="2" placeholder="例如 周二休息，二楼有座，午饭前去人少"')+
  `<label class="check"><input type="checkbox" name="pin" ${pin?'checked':''}>设为常用，选地点时排在前面</label>`+
  (item?'<button type="button" class="text" id="deletePlace">移除收藏</button>':''),
  '保存收藏',data=>{
   const place={id:item?.id||getId(),title:data.title,city:data.city,note:data.note}
   const issue=favoriteIssue(place,item)
   if(issue)return issue
   const details={}
   if(data.category)details.category=data.category
   if(data.address)details.address=data.address
   if(data.pin)details.pin=true
   const selected=Array.from(node.querySelectorAll('.place-pills input:checked'),x=>x.value)
   if(selected.length)details.tags=selected
   commit(place,details)
  },'<button type="button" id="placeBack" class="plain">返回</button>')
 const node=sheet.querySelector('form'),savePicture=FavoritePhotos.attach(node,photoId)
 node.classList.add('place-form')
 if(!item)wirePlaceImport(node)
 get('#placeBack').onclick=back
 if(item)get('#deletePlace').onclick=()=>removeFavorite(item,state)
 async function commit(place,details){
  if(sheet.oncancel)return
  const locked=Array.from(sheet.querySelectorAll('button:enabled,input:enabled,textarea:enabled,select:enabled'))
  locked.forEach(field=>field.disabled=true)
  sheet.oncancel=event=>event.preventDefault()
  node.querySelector('.err').textContent=''
  try{
   const id=await savePicture()
   if(!node.isConnected||!sheet.open)return
   if(id)details.photoId=id
   if(Object.keys(details).length)place.details=details
   if(item)db.favorites.splice(db.favorites.indexOf(item),1,place)
   else db.favorites.unshift(place)
   saveChange(state?'':'收藏已更新','favorite')
   FavoritePhotos.discard(photoId)
   render()
   if(!account&&!storageOk){sheet.close();tell(guestWarning());return}
   if(state)favoriteList(item?state:{})
   else{sheet.close();if(!account)tell('收藏已更新')}
  }catch(error){if(node.isConnected)dataError(error.message||'保存失败，请重试。')}
  finally{sheet.oncancel=null;locked.forEach(field=>field.disabled=false)}
 }
}
function removeFavorite(item,state){
 form('移除收藏？',`<p>「${escapeText(item.title)}」和它的收藏照片、备注将一并移除，已安排的路线保持不变。</p>`,'确认移除',()=>{
  db.favorites=db.favorites.filter(entry=>entry!==item)
  save()
  FavoritePhotos.discard(item.details?.photoId)
  render()
  if(!account&&!storageOk){sheet.close();tell(guestWarning());return}
  if(state)favoriteList(state)
  else sheet.close()
 },'<button type="button" id="keepPlace" class="plain">先留着</button>')
 get('#keepPlace').onclick=()=>favoriteEditor(item,state)
}
