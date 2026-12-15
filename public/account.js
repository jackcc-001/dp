
'use strict'
const hosted=document.documentElement.dataset.server==='1'
const channel=hosted&&typeof BroadcastChannel==='function'?new BroadcastChannel('walkbook-account'):null
let sessionChanged=false
if(channel)channel.onmessage=()=>{
 sessionChanged=true
 if(!saving&&!dirty&&!editingBook())location.reload()
 else warnRemote('账号已切换，请先保存草稿或导出本页备份再刷新。')
}
let account='',revision=0,syncError='',dirty=false,saving=false
let savedMessage='',remoteWarning='',checkingRevision=false
let storageOk=true,guestError=false,guestConflict=false,guestSnapshot=null,db
const storageKey='tokyo-techo-2',legacyStorageKey='tokyo-techo-1'
const placeStorageKey='tokyo-techo-3'
const cardProfileKey='tokyo-techo-card-profile'
const cancelledKey='tokyo-techo-cancelled'
const statisticsNotice='登录后按日本日期统计活跃、查看档期、打开表单和使用功能的情况。管理员可查看完整用户名、注册日、最近活跃日和实际使用天数。统计不含行程、地点、报价或账单明细。'
const pendingFeatures=new Set()
let recordedFeatures=new Set()

// 访客去重和手帖分开，不随手帖导出、导入或同步。收到确认后只保留日期。
const guestDayKey='walkbook-guest-day'
const guestOptOut='walkbook-no-guest-stats'
let guestPaused=false
function guestStatsEnabled(){
 try{return !guestPaused&&localStorage.getItem(guestOptOut)!=='off'}catch{return false}
}
function clearOldGuestDay(){
 try{
  const saved=localStorage.getItem(guestDayKey)
  if(saved&&saved.split('/')[0]!==today(Book.japan))localStorage.removeItem(guestDayKey)
 }catch{}
}
async function countGuest(day){
 if(account||sessionChanged||!guestStatsEnabled()||day!==today(Book.japan))return
 const saved=localStorage.getItem(guestDayKey)
 if(saved===day)return
 const [previous,token]=saved?.split('/')||[]
 const random=previous===day&&/^[a-f0-9]{32}$/.test(token)?token:
  Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('')
 const pending=day+'/'+random
 localStorage.setItem(guestDayKey,pending)
 await api('guest-use',{day,token:random})
 if(localStorage.getItem(guestDayKey)===pending)localStorage.setItem(guestDayKey,day)
}
// 统计失败不阻塞手帖。访客不上传功能名，仅在真正操作时按日本日期记一次。
async function recordUse(feature){
 if(!hosted||sessionChanged||!feature)return
 if(!account){
  if(!['trip','schedule','bill','poster','returncard','share','favorite','reply_copy'].includes(feature))return
  try{
   const day=today(Book.japan)
   if(navigator.locks)await navigator.locks.request(guestDayKey,()=>countGuest(day))
   else await countGuest(day)
  }catch{}
  return
 }
 const recorded=recordedFeatures
 const key=today(Book.japan)+'/'+feature
 if(recorded.has(key))return
 recorded.add(key)
 try{await api('activity',{feature})}
 catch{recorded.delete(key)}
}
function recordOpen(){
 if(!document.hidden){clearOldGuestDay();recordUse('open')}
}
document.addEventListener('visibilitychange',recordOpen)

// 旧页面仍会整本写回旧键。新版首次保存才另存，之后只允许手动核对旧页新增的记录。
function guestRaw(legacy=false){
 const detailed=localStorage.getItem(placeStorageKey)
 const current=localStorage.getItem(storageKey)
 if(legacy==='previous')return detailed===null?null:current
 if(legacy)return current===null&&detailed===null?null:localStorage.getItem(legacyStorageKey)
 return detailed??current??localStorage.getItem(legacyStorageKey)
}
// 可约卡的服务与展示偏好只跟随当前访客手帖。旧页面继续读写原键，
// 不覆盖它不认识的字段，也不必复制一份引用同一批本机照片的手帖。
function guestState(){
 return {raw:guestRaw(),offer:localStorage.getItem(cardProfileKey),cancelled:localStorage.getItem(cancelledKey)}
}
function guestUnchanged(){
 const current=guestState()
 return current.raw===guestSnapshot.raw&&current.offer===guestSnapshot.offer&&current.cancelled===guestSnapshot.cancelled
}
function guestData(snapshot){
 const {raw,offer,cancelled}=snapshot
 const data=raw===null?initial():JSON.parse(raw)
 if(offer!==null)data.profile.offer=JSON.parse(offer)
 if(cancelled!==null){
  // 旧页不认识取消状态，给它保留日常行程和同一批照片。新页、账号导入再补上只读历史。
  const archived=JSON.parse(cancelled)
  if(!Array.isArray(archived)||archived.some(t=>t.cancelled!==true||t.done!==true))throw Error('取消记录不完整')
  // 旧页重新导入取消前的备份或归档时进程中断，主记录中可能还有同编号行程。
  // 档期以取消记录为准。原件仍随主记录写回，登录后可以另存核对。
  const ids=new Set(archived.map(t=>t.id))
  snapshot.duplicates=data.trips.filter(t=>ids.has(t.id))
  data.trips=data.trips.filter(t=>!ids.has(t.id)).concat(archived)
 }
 return data
}
function writeGuest(){
 const {offer,...profile}=db.profile
 const trips=db.trips.filter(t=>!t.cancelled),archived=db.trips.filter(t=>t.cancelled)
 const {duplicates=[]}=guestSnapshot
 const next={duplicates,raw:JSON.stringify({...db,profile,trips:trips.concat(duplicates)}),offer:offer?JSON.stringify(offer):null,
  cancelled:archived.length?JSON.stringify(archived):null}
 const hasDetails=localStorage.getItem(placeStorageKey)!==null||db.favorites.some(item=>item.details)
 const key=hasDetails?placeStorageKey:storageKey
 const write=(key,value)=>value===null?localStorage.removeItem(key):localStorage.setItem(key,value)
 const written=[]
 try{
  for(const [field,slot] of [['offer',cardProfileKey],['cancelled',cancelledKey]]){
   if(next[field]===guestSnapshot[field])continue
   write(slot,next[field])
   written.push([slot,guestSnapshot[field]])
  }
  if(localStorage.getItem(key)!==next.raw)localStorage.setItem(key,next.raw)
 }catch(error){
  // 先归档再移出主记录。存储空间不足时回退已写的部分，保留原件。
  for(const [slot,value] of written.reverse())write(slot,value)
  throw error
 }
 guestSnapshot=next
}
function guestBook(){
 guestConflict=false
 try{
  guestSnapshot=guestState()
  const data=Book.read(guestData(guestSnapshot))
  guestError=false
  storageOk=true
  return data
 }catch{storageOk=false;guestError=true;return initial()}
}
function guestWarning(){
 if(account||storageOk)return ''
 if(guestConflict)return '另一页已修改访客手帖。本页没有覆盖它，请先导出本页备份，再重新加载核对。'
 return guestError?'无法读取本机手帖，原记录未覆盖。请先导出本页新增的记录。':'本机保存失败，修改只在本页，请先导出备份。'
}
async function api(path,values){
 if(path==='feedback'&&sessionChanged)throw Error('账号已切换，请先导出未同步的手帖备份并刷新。')
 const response=await fetch('/api/'+path,{method:values?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:values?{'Content-Type':'application/json'}:{},body:values?JSON.stringify(values):undefined,signal:AbortSignal.timeout(15000)}).catch(()=>{throw Error('暂时连不上服务器，请检查网络后重试。')})
 const result=await response.json().catch(()=>{throw Error('服务器暂时无法响应，请稍后再试。')})
 if(!response.ok)throw Error(result.error||'服务器暂时不可用。')
 return result
}
function useSession(session){
 sessionChanged=false
 pendingFeatures.clear()
 recordedFeatures=new Set()
 feedbackDraft={category:'idea',message:''}
 account=session.account||''
 revision=session.revision||0
 db=account?Book.read(session.book):guestBook()
 filters=archiveState()
 day=today()
 page=startPage()
 syncError=savedMessage=remoteWarning=''
 dirty=false
 sheet.close()
 sheet.replaceChildren()
 render()
 window.scrollTo(0,0)
 recordOpen()
}
async function boot(){
 if(!hosted)return useSession({})
 try{useSession(await api('session'))}
 catch{
  get('#main').innerHTML=`<section class="card"><h2>暂时没连上手帖</h2><p>请确认服务已经启动，再重新加载。</p>${btn('reload','重新加载','primary')}</section>`
 }
}
function status(){
 const label=account?(syncError?'尚未同步':dirty||saving?'正在保存…':remoteWarning?'请核对更新':'已保存到账号'):(storageOk?'访客 · 仅保存在此浏览器':'本机保存不可用，请导出备份')
 const warning=syncError||guestWarning()||remoteWarning
 get('#syncStatus').innerHTML=warning?`<div class="tip amber row"><div>${escapeText(warning)}</div><div class="inline">${syncError?btn('retry','重试','text'):''}${btn('backup','导出','text')}${btn('reload','重新加载','text')}</div></div>`:''
 const privacy=!account&&hosted?btn('guestPrivacy',guestStatsEnabled()?'访客统计 · 可关闭':'访客统计已关','text'):''
 const version=document.documentElement.dataset.version
 const release=version?`<span class="release" aria-label="当前版本 V${escapeText(version)}">V${escapeText(version)}</span>`:''
 get('#foot').innerHTML=`<span>${label}${release}</span><div class="foot-actions">${btn('account','数据管理','text','tune')}${hosted?btn('feedback','意见反馈','text','chat'):''}${privacy}</div>`
}
function saveChange(message,...features){
 if(account&&message){
  savedMessage=message
  tell('正在保存到账号…')
 }
 save(...features)
}
function save(...features){
 if(!account){
  if(!db)return
  const retry=dirty
  dirty=true
  storageOk=false
  try{
   if(!guestError&&!guestConflict){
    if(!guestUnchanged())guestConflict=true
    else{
     writeGuest()
     storageOk=true
     dirty=false
     if(features.length)recordUse(features.find(Boolean))
    }
   }
  }catch{}
  if(!storageOk||retry)status()
  return
 }
 for(const feature of features)if(feature)pendingFeatures.add(feature)
 dirty=true
 flush()
}
async function flush(){
 if(!account||saving||!dirty)return
 saving=true
 syncError=''
 status()
 try{
  while(dirty){
   if(sessionChanged)throw Error('账号已切换，请先导出本页备份再刷新。')
   dirty=false
   const features=[...pendingFeatures]
   const response=await api('book',{account,revision,book:db,placeDetails:1,cardProfile:1,cancellations:1})
   if(response.revision!==revision+1)throw Error('暂时无法确认保存结果，请重试。')
   revision=response.revision
   for(const feature of features){
    pendingFeatures.delete(feature)
    recordUse(feature)
   }
  }
  if(savedMessage&&!sheet.open)tell(savedMessage)
  savedMessage=''
 }catch(err){
  dirty=true
  syncError=err.message
  if(!sheet.open)tell('尚未同步，请重试或导出备份。')
 }finally{
  saving=false
  status()
 }
}
window.addEventListener('beforeunload',event=>{
 if(saving||dirty){event.preventDefault();event.returnValue=''}
})
window.addEventListener('online',()=>dirty?flush():checkRevision())

function editingBook(){
 return sheet.open||sheet.oncancel||feedbackDraft.message.trim()||
  document.activeElement?.matches('input,textarea,select,[contenteditable]')
}
function warnRemote(message){
 remoteWarning=message
 status()
 if(sheet.open){
  const box=sheet.querySelector('.inside')
  if(box&&!box.querySelector('[data-remote]')){
   const note=document.createElement('p')
   note.className='tip amber'
   note.dataset.remote='1'
   note.textContent=message
   box.prepend(note)
  }
 }
}
async function checkRevision(){
 if(!hosted||!account||!db||checkingRevision||document.hidden||dirty||saving||sessionChanged)return
 const prior=db,version=revision
 const stale=()=>document.hidden||dirty||saving||sessionChanged||db!==prior||revision!==version
 checkingRevision=true
 try{
  const latest=await api('revision')
  if(stale()||latest.account===account&&latest.revision===revision)return
  if(latest.account!==account){
   sessionChanged=true
   if(editingBook())warnRemote('登录状态已变化，请先保留草稿再重新加载。')
   else location.reload()
   return
  }
  const warn=()=>warnRemote('其他设备更新了手帖。本页编辑已保留，请先核对再继续。')
  if(editingBook())return warn()
  const session=await api('session')
  if(stale()||session.account!==account||session.revision<=revision)return
  if(editingBook())return warn()
  const fresh=Book.read(session.book)
  const selected=fresh.trips.some(t=>t.id===db.id)
  if(selected)fresh.id=db.id
  db=fresh
  revision=session.revision
  remoteWarning=''
  if(page==='welcome'||page==='walk'&&!selected)page=startPage()
  else if(page==='bill'&&!selected)page='bills'
  render()
  tell('已同步其他设备的修改')
 }catch{} // 弱网时保留当前页面，重连后再核对。
 finally{checkingRevision=false}
}
document.addEventListener('visibilitychange',checkRevision)
document.addEventListener('close',event=>{
 if(event.target===sheet&&remoteWarning&&!sheet.open)checkRevision()
},true)
// 从浏览器的前进后退缓存恢复时仍核对登录状态，避免用整页刷新打断编辑。
window.addEventListener('pageshow',async event=>{
 if(!event.persisted||!hosted||!db||sessionChanged||dirty||saving)return
 const priorBook=db, priorRevision=revision, priorGuest=guestSnapshot
 try{
  const session=await api('session')
  if(sessionChanged||db!==priorBook||revision!==priorRevision||guestSnapshot!==priorGuest)return
  if((session.account||'')===account&&(account?session.revision===revision:guestUnchanged()))return
  if(!saving&&!dirty&&!syncError&&(account||storageOk)&&!editingBook())useSession(session)
 }catch{} // 离线时保留当前页面
})
function loginForm(register=false,destination=''){
 if(!account&&dirty){
  modal('本页修改尚未保存',`<p class="tip amber">${guestWarning()} 重新加载后再登录或注册。</p><div class="pair">${btn('backup','导出本页备份','primary')}${btn('reload','重新加载','plain')}</div>`)
  return
 }
 const label=register?'创建账号':'登录'
 modal(label,`<form><div class="fields"><div class="tip">${register?'创建后会得到一本空白手帖。访客记录由你选择是否导入。':'登录后可在不同设备上查看自己的行程和账单。'}</div>
 ${field('用户名','username','','text','required minlength="3" maxlength="32" autocomplete="username" autocapitalize="off" placeholder="3–32 个字，可用中文"')}
 ${field('密码','password','','password',`required minlength="8" maxlength="128" autocomplete="${register?'new':'current'}-password" placeholder="至少 8 位"`)}
 ${register?field('再输一次密码','repeat','','password','required minlength="8" maxlength="128" autocomplete="new-password"')+'<p class="meta">请妥善保存密码，暂未开通找回功能。</p>':''}
 <p class="meta">${statisticsNotice}</p>
 </div><div class="err" role="alert"></div><div class="pair">${btn(destination?(register?'historyLogin:':'historyRegister:')+destination:(register?'login':'register'),register?'已有账号':'注册账号','plain')}<button type="submit" class="primary">${label}</button></div></form>`)
 const formNode=sheet.querySelector('form')
 formNode.onsubmit=async event=>{
  event.preventDefault()
  const data=Object.fromEntries(new FormData(formNode))
  const feedback=formNode.querySelector('.err')
  if(register&&data.password!==data.repeat){feedback.textContent='两次密码不一致。';return}
  feedback.textContent=''
  const buttons=sheet.querySelectorAll('button')
  buttons.forEach(b=>b.disabled=true)
  sheet.oncancel=e=>e.preventDefault()
  try{
   const session=await api(register?'register':'login',{username:data.username.trim(),password:data.password})
   useSession(session)
   if(destination){
    page=destination
    filters[page].mode='past'
    render()
    if(localStorageAvailable())modal('要一起带上访客记录吗？',`<p class="sub">这台设备里有一份访客手帖。可以先核对数量，再决定是否导入到当前账号。原来的访客记录仍会保留。</p><div class="pair">${btn('close','暂不导入','plain')}${btn('move','核对访客记录','primary')}</div><div class="err" role="alert"></div>`)
   }
   channel?.postMessage('changed')
   tell(register?'账号已创建':'已登录')
  }catch(err){feedback.textContent=err.message}
  finally{sheet.oncancel=null;buttons.forEach(b=>b.disabled=false)}
 }
}
function guestPrivacy(){
 const enabled=guestStatsEnabled()
 modal('访客统计',`<div class="stack">
 <p>只打开手帖不会计数。保存行程、档期、账单、收藏地点，生成卡片、预览分享文案或复制档期回复时，每个浏览器每天计一次。</p>
 <p class="sub">仅发送日本日期和当天的随机标记，不发送手帖内容、功能名或设备指纹。每天重新计数，不跨天关联。</p>
 <p class="sub">此设置保存在当前浏览器。关闭后停止上报，已汇总的数量会保留。</p>
 ${btn('toggleGuest',enabled?'关闭访客统计':'开启访客统计','primary')}
 <div role="alert" class="err"></div></div>`)
 get('[data-do=toggleGuest]').onclick=()=>{
  try{
   if(enabled){
    localStorage.setItem(guestOptOut,'off')
    const value=localStorage.getItem(guestDayKey)
    if(value)localStorage.setItem(guestDayKey,value.split('/')[0])
   }else localStorage.removeItem(guestOptOut)
   guestPaused=false
   sheet.close();status();tell(enabled?'已关闭访客统计':'已开启访客统计')
  }catch{guestPaused=true;status();dataError('无法保存设置，本页已暂停访客统计。')}
 }
}
function accountMenu(){
 const local=account&&localStorageAvailable()
 let duplicateCopy
 if(local){
  try{
   const snapshot=guestState()
   if(snapshot.cancelled){
    const guest=guestData(snapshot)
    if(snapshot.duplicates.length)duplicateCopy=Book.read({...guest,trips:snapshot.duplicates,blocks:[],favorites:[],profile:{name:'',about:''}})
   }
  }catch{} // 存储不可用也不妨碍打开账号菜单。
 }
 modal(account?'我的账号':'我的手帖',`<div class="stack">
 <div class="tip"><strong>${account?escapeText(account):'访客模式'}</strong><p>${account?escapeText(syncError||remoteWarning||(saving?'正在保存':'数据已保存在服务器，切回手帖会核对更新。')):'记录只存在当前浏览器，清除网站数据前请先备份。'}</p></div>
 ${!account&&hosted?`<div class="pair">${btn('login','登录','primary')}${btn('register','注册账号','plain')}</div>`:''}
 <div class="row"><div><h3>${escapeText(db.region.city)} · ${db.region.currency}</h3><p class="sub">城市、收费和接单时间</p></div>${btn('defaults','常用设置','secondary','tune')}</div>
 <div class="row"><div><h3>收藏地点</h3><p class="sub">${db.favorites.length?'已收藏 '+db.favorites.length+' 个地点':'常去的店和休息点'}</p></div>${btn('favorites','我的收藏','secondary','heart')}</div>
 <div class="row"><div><h3>我的信息</h3><p class="sub">关于我、服务和预约要求</p></div>${btn('profile','编辑介绍','secondary','edit')}</div>
 ${HomeScreen.available()?btn('install','添加到手机桌面','secondary','phone'):''}
 <div class="pair">${btn('backup','导出备份','plain')}${btn('import','导入备份','plain')}</div>
 ${db.favorites.some(place=>place.details?.photoId)?'<p class="meta">JSON 备份含收藏文字和标签，不含照片。需要保留照片时请在收藏里单独保存。</p>':''}
 ${local?btn('move','从本机访客导入','secondary'):'' }
 ${duplicateCopy?`<div class="tip amber">本机还有 ${duplicateCopy.trips.length} 条与已取消行程同编号的旧记录，导入时以取消记录为准。<button type="button" class="text" id="duplicateBackup">另存旧记录核对</button></div>`:''}
 ${localStorageAvailable('previous')?`<details class="optional"><summary>上一版访客记录</summary><div class="fields">
 <p class="sub">如果还用过旧页面，可以核对它新增的记录。已有记录会保留。</p>
 <div class="pair">${btn('previousMove','核对并导入','secondary')}${btn('previousBackup','导出上一版','plain')}</div></div></details>`:''}
 ${localStorageAvailable(true)?`<details class="optional"><summary>旧版访客记录</summary><div class="fields">
 <p class="sub">如果旧页面后来又记了新单，可以核对后补到${account?'当前账号':'当前访客手帖'}。相同编号会跳过，旧版原件保留。${account?'':'含历史记录时需先登录。'}</p>
 <div class="pair">${btn('legacyMove','核对并导入','secondary')}${btn('legacyBackup','导出旧版备份','plain')}</div></div></details>`:''}
 ${account&&db.trips.some(item=>item.id==='sample')?btn('open:sample','查看旧版示例记录','text','book'):''}
 ${hosted?btn('feedback','意见反馈','secondary','chat'):''}
 ${!account&&hosted?btn('guestPrivacy','访客统计 · '+(guestStatsEnabled()?'已开启':'已关闭'),'text'):''}
 ${account?'<p class="meta">'+statisticsNotice+'</p>'+btn('logout','退出登录','text'):''}
 <div class="version-panel" id="versionPanel" hidden></div><div role="alert" class="err"></div></div>`)
 if(typeof PageUpdates!=='undefined')PageUpdates.attachMenu()
 if(duplicateCopy)get('#duplicateBackup').onclick=()=>downloadBackup(duplicateCopy,'-取消前旧记录')
}
function localStorageAvailable(legacy=false){
 try{return guestRaw(legacy)!==null}catch{return false}
}
function downloadBackup(book=db,suffix=''){
 const href=URL.createObjectURL(new Blob([JSON.stringify(book,null,2)],{type:'application/json'}))
 const a=document.createElement('a')
 a.download='带路手帖-'+today()+suffix+'.json'
 a.href=href
 a.click()
 setTimeout(()=>URL.revokeObjectURL(href),10000)
}
function dataError(message){
 const alert=sheet.querySelector('.err')
 if(alert){alert.textContent=message;alert.scrollIntoView({block:'nearest'})}
 else tell(message)
}
function importBook(raw,includeDemo){
 try{
  const incoming=Book.read(JSON.parse(raw))
  // 照片仅属于来源浏览器或账号。不能用导入的编号读取或上传其他位置的照片。
  const hasPhotos=incoming.favorites.some(place=>place.details?.photoId)
  if(hasPhotos)for(const item of incoming.favorites){
   if(!item.details?.photoId)continue
   delete item.details.photoId
   if(!Object.keys(item.details).length)delete item.details
  }
  if(!account&&[...incoming.trips,...incoming.blocks].some(t=>Book.isPast(t))){signInForHistory();return}
  const hasSample=incoming.trips.some(t=>t.id==='sample')||incoming.blocks.some(b=>demoId(b.id))
  if(hasSample&&includeDemo===undefined){
   const hint=incoming.trips.find(t=>t.id==='sample')?.title
   form('要带上示例吗？',`<p class="tip">备份里有示例记录${hint?'「'+escapeText(hint)+'」':''}。如果你改过示例并想保留它，请勾选。接下来还可以核对数量。</p>
   <label class="check"><input name="include" type="checkbox">一起导入示例行程和示例私人安排</label>`,'下一步',data=>{importBook(raw,!!data.include)})
   return
  }
  if(hasSample&&!includeDemo){
   incoming.trips=incoming.trips.filter(t=>!demoId(t.id))
   incoming.blocks=incoming.blocks.filter(b=>!demoId(b.id))
   if(!incoming.trips.some(t=>t.id===incoming.id))incoming.id=incoming.trips[0]?.id||''
   if(incoming.profile.name==='小葵'&&['喜欢散步和拍照，愿意陪你慢慢逛，找些有意思的小店。','在东京读书，喜欢逛文具店、散步和拍照。可以陪你逛街，帮忙用日语沟通。'].includes(incoming.profile.about))incoming.profile={...incoming.profile,name:'',about:''}
   if(emptyBook(incoming)){dataError('排除示例后没有其余记录。');return}
  }
  const pristine=emptyBook(db)
  const used=new Set([...db.trips,...db.blocks,...db.favorites].map(entry=>entry.id))
  const existing=new Set(db.favorites.map(Book.favoriteKey))
  const favorites=incoming.favorites.filter(item=>!used.has(item.id)&&!existing.has(Book.favoriteKey(item)))
  const trips=incoming.trips.filter(t=>!used.has(t.id)),blocks=incoming.blocks.filter(b=>!used.has(b.id))
  const skipped=incoming.trips.length+incoming.blocks.length+incoming.favorites.length-trips.length-blocks.length-favorites.length
  if(!pristine&&!trips.length&&!blocks.length&&!favorites.length)throw Error('没有新的行程、私人安排或收藏可导入，已有资料和设置会保留。')
  if([db.trips.length+trips.length,db.blocks.length+blocks.length,db.favorites.length+favorites.length].some(n=>n>10000))throw Error('导入后记录超过上限，请先整理备份。')
  const destination=page==='trips'||page==='bills'?page:''
  confirmAction('核对导入内容',`将向${account?'账号「'+account+'」':'本机访客手帖'}添加 ${trips.length} 条行程、${blocks.length} 条私人安排、${favorites.length} 个收藏。${hasPhotos?'照片留在原账号或原浏览器，不随导入迁移。':''}${pristine?'常用设置和可约卡资料会一并导入。':'保留原有资料和常用设置，跳过 '+skipped+' 条重复记录。'}请核对重复档期。旧版已收款保持原值，请勿再次记成定金。`,'确认导入',()=>{
   if(pristine)db=incoming
   else{db.trips.push(...trips);db.blocks.push(...blocks);db.favorites.push(...favorites);if(trips.length)db.id=trips[0].id}
   page=destination||startPage();day=trip()?.date||today();changed('已导入，请核对档期与费用',true)
  })
 }catch(err){dataError(/^(没有新的|导入后记录)/.test(err.message)?err.message:'无法读取文件，请选择有效的手帖 JSON 备份。')}
}
function emptyBook(book){
 if(book.trips.length||book.blocks.length||book.favorites.length||book.profile.name||book.profile.about||book.profile.offer)return false
 const fresh=Book.blank()
 return [book.region,book.defaults].every((values,i)=>Object.entries(i?fresh.defaults:fresh.region).every(([key,value])=>values[key]===value))
}
function importPrompt(){
 modal('导入备份',`<div class="stack"><p>选择手帖导出的 JSON 文件，或粘贴旧版浏览器里的手帖数据。确认后才会保存。</p><input type="file" id="file" accept=".json,application/json">${box('或粘贴手帖数据','legacy','',4194304)}${btn('readImport','检查内容','primary')}<p class="err" role="alert"></p></div>`)
}
async function accountAction(key){
 if(key==='reload'){location.reload();return}
 if(key==='account'){accountMenu();return}
 if(key==='guestPrivacy'&&!account&&hosted){guestPrivacy();return}
 if(key==='backup'){
  if(!account&&[...db.trips,...db.blocks].some(t=>Book.isPast(t))){
   if(!dirty){signInForHistory();return}
   confirmAction('导出本页可见记录？','这份备份保留当前和未来的行程、私人安排、收藏、介绍和常用设置，不含需登录查看的历史。','导出本页备份',()=>{
    const trips=Book.visible(db.trips,false),blocks=Book.visible(db.blocks,false)
    const id=trips.some(t=>t.id===db.id)?db.id:trips[0]?.id||''
    downloadBackup({...db,trips,blocks,id},'-不含历史')
    sheet.close()
   })
   return
  }
  downloadBackup();return
 }
 if(key==='retry'){flush();return}
 if(key==='import'){importPrompt();return}
 if((key==='move'&&account)||['legacyMove','legacyBackup','previousMove','previousBackup'].includes(key)){
  try{
   const raw=guestRaw(key.startsWith('previous')?'previous':key!=='move')
   if(raw===null){dataError('未找到这份访客记录，请重新打开数据管理。');return}
   if(key==='move')importBook(JSON.stringify(guestData(guestState())))
   else if(!key.endsWith('Backup'))importBook(raw)
   else{
    const old=Book.read(JSON.parse(raw))
    if(!account&&[...old.trips,...old.blocks].some(t=>Book.isPast(t))){signInForHistory();return}
    downloadBackup(old,'-旧版访客')
   }
  }catch{dataError('暂时无法读取这份访客记录，请检查浏览器存储。')}
  return
 }
 if(key==='readImport'){
  const file=get('#file').files[0]
  if(file?.size>4194304){dataError('备份文件超过 4 MB。');return}
  const raw=file?await file.text():get('[name="legacy"]').value
  importBook(raw);return
 }
 if(key==='region'){defaultsEditor(null,true);return}
 if(!hosted)return
 if(key==='feedback'||key==='myFeedback'){
  if(sessionChanged){tell('账号已切换，请先导出手帖备份再刷新。');return}
  if(key==='feedback')feedbackForm()
  else await myFeedback()
  return
 }
 if(key==='login'||key==='register'){loginForm(key==='register');return}
 if(key==='logout'){
  if(saving||dirty){dataError('还有未保存的修改，请先同步或导出备份。');return}
  try{await api('logout',{});useSession({});channel?.postMessage('changed');tell('已退出，当前显示访客手帖')}
  catch(e){sheet.querySelector('.err').textContent=e.message}
 }
}

