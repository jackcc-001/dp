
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
let completeBook=false,savingTask,ledgerPanel
let savedMessage='',remoteWarning='',checkingRevision=false
let storageOk=true,guestError=false,guestConflict=false,guestSnapshot=null,db
const storageKey='tokyo-techo-2',legacyStorageKey='tokyo-techo-1'
const placeStorageKey='tokyo-techo-3'
const cardProfileKey='tokyo-techo-card-profile'
const cancelledKey='tokyo-techo-cancelled'
const duplicateKey='tokyo-techo-cancelled-originals'
// V3.6 不能读取有定金余额的归档，也要求同号副本在对应的归档里有原单。
// 两类数据各用一组键，旧页只能看到、写回它认识的那一组。
const guestKeys={offer:cardProfileKey,originals:duplicateKey,cancelled:cancelledKey,
 depositOriginals:'tokyo-techo-cancel-deposit-originals',deposits:'tokyo-techo-cancel-deposits'}
const guestFields=['raw',...Object.keys(guestKeys)]
const statisticsNotice='登录后按日本日期统计活跃、查看档期、打开表单和使用功能的情况。管理员可查看完整用户名、注册日、最近活跃日、实际使用天数和最近使用的手帖版本及记录日期。统计不含行程、地点、报价或账单明细。'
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
function guestState(legacy=false){
 const snapshot={legacy,raw:guestRaw(legacy)}
 for(const [field,slot] of Object.entries(guestKeys)){
  snapshot[field]=!legacy||field==='cancelled'||field==='deposits'?localStorage.getItem(slot):null
 }
 return snapshot
}
function guestUnchanged(snapshot=guestSnapshot){
 const current=guestState(snapshot.legacy)
 return guestFields.every(key=>current[key]===snapshot[key])
}
function guestArchive(raw,originals,withDeposit){
 if(originals!==null&&raw===null)throw Error('缺少取消记录')
 const rows=raw===null?[]:JSON.parse(raw)
 if(!Array.isArray(rows)||rows.some(t=>t.cancelled!==true||t.done!==true||(t.cancelDeposit!==undefined)!==withDeposit))throw Error('取消记录不完整')
 const ids=new Set(rows.map(t=>t.id))
 const copies=originals===null?[]:JSON.parse(originals)
 if(ids.size!==rows.length||!Array.isArray(copies)||copies.some(t=>!ids.has(t.id)))throw Error('旧记录不完整')
 return {rows,ids,copies}
}
function guestData(snapshot){
 const data=snapshot.raw===null?initial():JSON.parse(snapshot.raw)
 if(snapshot.offer!==null)data.profile.offer=JSON.parse(snapshot.offer)
 const old=guestArchive(snapshot.cancelled,snapshot.originals,false)
 const deposits=guestArchive(snapshot.deposits,snapshot.depositOriginals,true)
 // 旧页可能再次导入取消前的副本，甚至再次取消。优先保留带定金决定的新归档，
 // 旧归档保留在原键，同号原件只在本人登录后提供核对。
 const conflicts=data.trips.filter(t=>old.ids.has(t.id)||deposits.ids.has(t.id))
 data.trips=data.trips.filter(t=>!old.ids.has(t.id)&&!deposits.ids.has(t.id))
 if(snapshot.legacy){
  for(const layer of [old,deposits])if(layer.rows.length)Book.read({...Book.blank(),trips:layer.rows})
  snapshot.skipped=conflicts.length
  return data
 }
 data.trips.push(...old.rows.filter(t=>!deposits.ids.has(t.id)),...deposits.rows)
 const seen=new Set([...old.copies,...deposits.copies].map(t=>JSON.stringify(t)))
 for(const t of conflicts){
  const text=JSON.stringify(t)
  if(!seen.has(text)){
   const layer=deposits.ids.has(t.id)?deposits:old
   layer.copies.push(t)
   seen.add(text)
  }
 }
 snapshot.duplicates=old.copies
 snapshot.depositDuplicates=deposits.copies
 snapshot.shadowed=old.rows.filter(t=>deposits.ids.has(t.id))
 return data
}
function writeGuest(){
 const {offer,...profile}=db.profile
 const trips=db.trips.filter(t=>!t.cancelled),deposits=db.trips.filter(t=>t.cancelled&&t.cancelDeposit)
 // 原有普通取消单只读，保留旧键中的顺序和金额，仅追加新取消单。
 const archived=guestSnapshot.cancelled===null?[]:JSON.parse(guestSnapshot.cancelled)
 const saved=new Set(archived.map(t=>t.id))
 for(const t of db.trips)if(t.cancelled&&!t.cancelDeposit&&!saved.has(t.id))archived.push(t)
 const {duplicates=[],depositDuplicates=[]}=guestSnapshot
 const next={duplicates,depositDuplicates,originals:duplicates.length?JSON.stringify(duplicates):null,
  depositOriginals:depositDuplicates.length?JSON.stringify(depositDuplicates):null,
  deposits:deposits.length?JSON.stringify(deposits):null,
  raw:JSON.stringify({...db,profile,trips}),offer:offer?JSON.stringify(offer):null,
  cancelled:archived.length?JSON.stringify(archived):null}
 const hasDetails=localStorage.getItem(placeStorageKey)!==null||db.favorites.some(item=>item.details)
 const key=hasDetails?placeStorageKey:storageKey
 const write=(key,value)=>value===null?localStorage.removeItem(key):localStorage.setItem(key,value)
 const written=[]
 try{
  for(const [field,slot] of Object.entries(guestKeys)){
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
 const headers=values?{'Content-Type':'application/json'}:{}
 if(['session','revision','login','register','book'].includes(path)){
  headers['X-Walkbook-Cancellations']='1'
  headers['X-Walkbook-Cancel-Deposits']='1'
 }
 // 取当前页面实际加载的版本。沿用登录后的活跃上报和唤醒核对，不额外请求或标识设备。
 if(account&&(path==='activity'||path==='revision')){
  const {version,build}=document.documentElement.dataset
  if(version&&build){
   headers['X-Walkbook-Version']=version
   headers['X-Walkbook-Build']=build
  }
 }
 const response=await fetch('/api/'+path,{method:values?'POST':'GET',credentials:'same-origin',cache:'no-store',headers,body:values?JSON.stringify(values):undefined,signal:AbortSignal.timeout(15000)}).catch(()=>{throw Error('暂时连不上服务器，请检查网络后重试。')})
 const result=await response.json().catch(()=>{throw Error('服务器暂时无法响应，请稍后再试。')})
 if(!response.ok)throw Error(result.error||'服务器暂时不可用。')
 return result
}
// 旧页的精简副本有额外的版本区间。只在比较新旧时去掉偏移，保存仍使用原版本号。
const revisionRange=2**31
function completeView(result){
 return result?.complete===true&&Number.isSafeInteger(result.revision)&&result.revision>=0&&result.revision<revisionRange
}
function useSession(session,view){
 sessionChanged=false
 completeBook=completeView(session)
 pendingFeatures.clear()
 recordedFeatures=new Set()
 feedbackDraft={category:'idea',message:''}
 account=session.account||''
 if(typeof UpdateView!=='undefined')UpdateView.bind(account)
 revision=session.revision||0
 db=account?Book.read(session.book):guestBook()
 filters=archiveState()
 day=today()
 page=startPage()
 syncError=savedMessage=remoteWarning=''
 dirty=false
 sheet.close()
 sheet.replaceChildren()
 const position=view?UpdateView.select(view):null
 render()
 window.scrollTo(0,0)
 position?.()
 recordOpen()
}
async function boot(){
 if(!hosted)return useSession({})
 try{
  const session=await api('session')
  const view=typeof UpdateView!=='undefined'&&await UpdateView.take(session.account||'')
  useSession(session,view)
 }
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
function flush(){
 if(saving)return savingTask
 if(!account||!dirty)return
 return savingTask=pushChanges()
}
async function pushChanges(){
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
  if(typeof PageUpdates!=='undefined')PageUpdates.retry()
 }
}
window.addEventListener('beforeunload',event=>{
 if(saving||dirty){event.preventDefault();event.returnValue=''}
})
window.addEventListener('online',()=>dirty?flush():checkRevision())

function editingBook(reportMonth=''){
 const focus=document.activeElement
 return sheet.oncancel||feedbackDraft.message.trim()||sheet.open&&!reportMonth||
  focus?.matches('input,textarea,select,[contenteditable]')&&(!reportMonth||focus!==sheet.querySelector('#monthlySelect'))
}
function warnRemote(message){
 if(!message&&!remoteWarning)return
 remoteWarning=message
 status()
 if(sheet.open){
  const box=sheet.querySelector('.inside')
  if(!box)return
  const current=box.querySelector('[data-remote]')
  if(!message)return current?.remove()
  const note=current||document.createElement('p')
  note.className='tip amber'
  note.dataset.remote='1'
  note.textContent=message
  if(!current)box.prepend(note)
 }
}
function refreshBook(fresh,month=''){
 const selected=fresh.trips.some(t=>t.id===db.id&&(account||!Book.isPast(t)))
 if(selected)fresh.id=db.id
 db=fresh
 remoteWarning=''
 if(page==='welcome'||page==='walk'&&!selected)page=startPage()
 else if(page==='bill'&&!selected)page='bills'
 render()
 if(month)Monthly.open(month,false,completeBook?'':'尚未确认手帖完整，金额可能不完整。')
}
function readGuestChanges(){
 const snapshot=guestState()
 if(guestFields.some(key=>key!=='offer'&&snapshot[key]===null&&guestSnapshot[key]!=null))throw Error('本机记录缺失')
 return {snapshot,fresh:Book.read(guestData(snapshot))}
}
function refreshGuest(){
 // 不用 guestBook 的空白回退。只有主记录和取消归档都能验证时才替换当前手帖。
 try{
  if(!guestSnapshot)return
  if(guestUnchanged())return warnRemote('')
  if(editingBook())return warnRemote('另一页更新了访客手帖。请先保留编辑，再核对档期。')
  const {snapshot,fresh}=readGuestChanges()
  guestSnapshot=snapshot
  refreshBook(fresh)
  tell('已同步本机其他页面的修改')
 }catch{warnRemote('暂时无法核对本机记录。请先导出本页备份，再检查档期。')}
}
async function checkRevision(restored=false){
 if(!db||checkingRevision||checkingLedger()||document.hidden||dirty||saving||syncError||sessionChanged||!account&&!storageOk)return
 if(!account)refreshGuest()
 if(!hosted||!account&&!restored)return
 const prior=db,version=revision,snapshot=guestSnapshot
 const stale=()=>document.hidden||checkingLedger()||dirty||saving||syncError||sessionChanged||db!==prior||revision!==version||guestSnapshot!==snapshot
 const report=()=>typeof Monthly==='undefined'?'':Monthly.activeMonth?.()||''
 const warn=()=>warnRemote('其他设备更新了手帖。本页编辑已保留，请先核对档期和月报。')
 checkingRevision=true
 try{
  const latest=await api(restored?'session':'revision')
  if(stale())return
  if((latest.account||'')===account){
   if(!account)return
   if(completeBook&&!completeView(latest))return warnRemote('未能确认手帖完整，已保留本页。请更新后核对。')
   if(latest.revision===revision&&(completeBook||!completeView(latest))){
    if(report()&&completeBook)Monthly.verified()
    return warnRemote('')
   }
  }
  if(latest.account===account&&editingBook(report()))return warn()
  const session=restored?latest:await api('session')
  if(stale())return
  if((session.account||'')!==account){
   if(!editingBook())return useSession(session)
   sessionChanged=true
   return warnRemote('登录状态已变化，请先保留草稿再重新加载。')
  }
  if(!account||!Number.isSafeInteger(session.revision))return
  if(!completeView(session)&&(completeBook||session.revision>=revisionRange))return warnRemote('未能确认手帖完整，已保留本页。请更新后核对。')
  if(session.revision<revision%revisionRange||session.revision===revision&&completeBook)return
  const month=report()
  if(editingBook(month))return warn()
  const fresh=Book.read(session.book)
  revision=session.revision
  completeBook=completeView(session)
  refreshBook(fresh,month)
  tell('已同步其他设备的修改')
 }catch{
  if(!stale()&&account&&!remoteWarning&&(page==='plan'||report())){
   warnRemote('暂时无法核对其他设备的修改。档期和月报可能已变动，请联网后再确认。')
  }
 }
 finally{checkingRevision=false}
}
document.addEventListener('visibilitychange',()=>checkRevision())
document.addEventListener('close',event=>{
 if(event.target===sheet&&remoteWarning&&!sheet.open)checkRevision()
},true)
// 从浏览器的前进后退缓存恢复时仍核对登录状态，避免用整页刷新打断编辑。
window.addEventListener('pageshow',event=>{if(event.persisted)return checkRevision(true)})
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
   if(snapshot.cancelled||snapshot.deposits){
    const guest=guestData(snapshot)
    const trips=[...snapshot.duplicates,...snapshot.depositDuplicates,...snapshot.shadowed]
    if(trips.length)duplicateCopy={version:'review-only',region:guest.region,trips}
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
 ${duplicateCopy?`<div class="tip amber">本机还有 ${duplicateCopy.trips.length} 条与已取消行程同编号的旧记录。另存文件仅供核对，不能导入。<button type="button" class="text" id="duplicateBackup">另存旧记录核对</button></div>`:''}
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
 try{return guestRaw(legacy)!==null||!legacy&&(localStorage.getItem(cancelledKey)!==null||localStorage.getItem(guestKeys.deposits)!==null)}catch{return false}
}
function downloadBackup(book=db,suffix=''){
 // V3.5 读到普通 V3 备份会把取消单当作已结束。只有含取消单的文件才要求新版读取。
 if(book.version===3&&book.trips.some(t=>t.cancelDeposit)){
  book={...book,version:'3-cancel-deposits'}
  suffix+='-含取消定金-需V3.7.0或以上'
 }else if(book.version===3&&book.trips.some(t=>t.cancelled)){
  book={...book,version:'3-cancelled'}
  suffix+='-含取消单-需V3.6.1或以上'
 }
 const href=URL.createObjectURL(new Blob([JSON.stringify(book)],{type:'application/json'}))
 const a=document.createElement('a')
 a.download='带路手帖-'+today()+suffix+'.json'
 a.href=href
 a.click()
 setTimeout(()=>URL.revokeObjectURL(href),10000)
}

// 核对时可以关掉弹窗。迟到的回执不能打开已关闭的月报、下载文件或覆盖新编辑。
function checkingLedger(){
 return !!ledgerPanel&&sheet.open&&get('#ledgerCheck')===ledgerPanel
}
function localBackup(reason){
 const owner=account,original=db
 confirmAction('保存本机应急备份？',reason+' 这份文件只包含本页的记录，可能缺少其他设备的修改。请保留原文件，联网同步后再导出账号备份。','保存应急备份',()=>{
  if(account!==owner||db!==original)return '手帖已变化，请重新导出。'
  downloadBackup(db,'-本机应急备份-未核对')
  sheet.close()
 })
}
function accountBackup(book){
 const cancelled=book.trips.filter(t=>t.cancelled).length
 const line=`共 ${book.trips.length} 条行程${cancelled?'，其中已取消 '+cancelled+' 条':''}。包含账目、档期、收藏文字和个人设置，不含照片。`
 modal('已核对账号记录',`<div class="fields"><p class="sub">${line}</p>
  <p class="meta">如果没有弹出保存提示，可再次保存这份备份。</p>
  <button type="button" class="secondary wide" id="saveCopy">再次保存</button></div>`)
 const owner=account
 const saveCopy=()=>{
  if(owner!==account||sessionChanged)return dataError('登录状态已变化，请重新打开手帖。')
  downloadBackup(book,'-账号手帖')
 }
 get('#saveCopy').onclick=saveCopy
 saveCopy()
}

// 月报先查轻量版本。备份始终读取服务器原件，不从列表、筛选结果或当前视图拼装。
async function verifyLedger(kind,month=''){
 if(!account||checkingLedger())return
 const report=kind==='month',owner=account,original=db
 const title=report?'收入月报':'导出备份'
 modal(title,'<p class="sub" id="ledgerCheck" role="status">正在核对账号里的最新记录…</p>')
 const panel=ledgerPanel=get('#ledgerCheck')
 const active=()=>ledgerPanel===panel&&checkingLedger()&&account===owner&&db===original
 const fallback=reason=>{
  if(report)Monthly.open(month,false,reason+' 当前显示本页记录，金额可能不完整。')
  else localBackup(reason)
 }
 const changedAccount=()=>{
  sessionChanged=true
  const message='登录状态已变化，请重新加载后核对账号。'
  warnRemote(message)
  if(dirty||saving||syncError)return localBackup(message)
  modal(title,`<p class="tip amber">${message}</p>${btn('reload','重新加载','primary wide')}`)
 }
 function ready(){
  if(!active())return false
  if(sessionChanged){changedAccount();return false}
  if(document.hidden){
   modal(title,`<p class="sub">已暂停核对，请回到手帖后重试。</p>${btn(report?'monthly':'backup','重新核对','primary wide')}`)
   return false
  }
  if(saving||dirty||syncError){fallback('本页还有修改尚未同步。');return false}
  return true
 }
 try{
  if(saving)await savingTask
  if(!ready())return
  if(navigator.onLine===false)return fallback('当前离线，尚未核对账号记录。')
  const version=revision
  let minimum=version%revisionRange
  function matches(result){
   if(!ready())return false
   if(result?.account===null||typeof result?.account==='string'&&result.account!==owner){changedAccount();return false}
   if(result?.account!==owner||revision!==version||!completeView(result)||result.revision<minimum){
    fallback('未能确认手帖完整，请重新加载后核对。')
    return false
   }
   return true
  }
  let session,fresh
  try{
   if(report&&completeBook){
    const latest=await api('revision')
    if(!matches(latest))return
    minimum=latest.revision
   }
   if(!report||!completeBook||minimum>version){
    session=await api('session')
    if(!matches(session))return
    fresh=Book.read(session.book)
   }
  }catch{
   if(ready())fallback('暂时无法核对账号记录，请联网后重试。')
   return
  }
  if(fresh&&(session.revision>version||!completeBook)){
   revision=session.revision
   completeBook=true
   refreshBook(fresh)
  }else warnRemote('')
  if(report)Monthly.open(month)
  else accountBackup(session.book)
 }finally{
  if(ledgerPanel===panel)ledgerPanel=null
  if(typeof PageUpdates!=='undefined')PageUpdates.retry()
 }
}
function dataError(message){
 const alert=sheet.querySelector('.err')
 if(alert){alert.textContent=message;alert.scrollIntoView({block:'nearest'})}
 else tell(message)
}
function importBook(raw,includeDemo,source){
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
   <label class="check"><input name="include" type="checkbox">一起导入示例行程和示例私人安排</label>`,'下一步',data=>{importBook(raw,!!data.include,source)})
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
  const cancelled=new Set(db.trips.filter(t=>t.cancelled).map(t=>t.id))
  const conflicts=incoming.trips.filter(t=>used.has(t.id)&&(t.cancelled||cancelled.has(t.id))).length
  const notice=(source?.skipped?`旧副本中有 ${source.skipped} 条与本机已取消行程同编号，已跳过，原件保留。`:'')+
   (conflicts?`有 ${conflicts} 条重复记录涉及取消，保留当前手帖的状态和账目。请先备份，再核对档期和收支。`:'')
  if((!pristine||source?.skipped)&&!trips.length&&!blocks.length&&!favorites.length){
   dataError('没有新的行程、私人安排或收藏可导入。'+(notice||'已有资料和设置会保留。'))
   return
  }
  if([db.trips.length+trips.length,db.blocks.length+blocks.length,db.favorites.length+favorites.length].some(n=>n>10000))throw Error('导入后记录超过上限，请先整理备份。')
  const destination=page==='trips'||page==='bills'?page:''
  confirmAction('核对导入内容',`将向${account?'账号「'+account+'」':'本机访客手帖'}添加 ${trips.length} 条行程、${blocks.length} 条私人安排、${favorites.length} 个收藏。${hasPhotos?'照片留在原账号或原浏览器，不随导入迁移。':''}${pristine?'常用设置和可约卡资料会一并导入。':'保留原有资料和常用设置，跳过 '+skipped+' 条重复记录。'}${notice||'请核对重复档期。'}旧版已收款保持原值，请勿再次记成定金。`,'确认导入',()=>{
   try{
    if(source&&!guestUnchanged(source))return '访客记录已变化，请重新核对后再导入。'
   }catch{return '暂时无法核对访客记录，未导入。'}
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
  if(account)return verifyLedger('backup')
  let source=db
  // 另一访客页面可能已经改过账目或取消了行程。只读新副本，不回写、不绕过历史权限。
  if(!dirty&&storageOk){
   try{if(!guestUnchanged())source=readGuestChanges().fresh}
   catch{return dataError('暂时无法核对本机记录，请保留原页面，检查浏览器存储后重试。')}
  }
  if([...source.trips,...source.blocks].some(t=>Book.isPast(t))){
   if(!dirty){signInForHistory();return}
   confirmAction('导出本页可见记录？','这份备份保留当前和未来的行程、私人安排、收藏、介绍和常用设置，不含需登录查看的历史。','导出本页备份',()=>{
    const trips=Book.visible(db.trips,false),blocks=Book.visible(db.blocks,false)
    const id=trips.some(t=>t.id===db.id)?db.id:trips[0]?.id||''
    downloadBackup({...db,trips,blocks,id},'-本机应急备份-不含历史')
    sheet.close()
   })
   return
  }
  downloadBackup(source,dirty||!storageOk?'-本机应急备份':'-访客手帖');return
 }
 if(key==='retry'){flush();return}
 if(key==='import'){importPrompt();return}
 if((key==='move'&&account)||['legacyMove','legacyBackup','previousMove','previousBackup'].includes(key)){
  try{
   const source=guestState(key.startsWith('previous')?'previous':key!=='move')
   const {raw}=source
   if(raw===null&&(source.legacy||!source.cancelled&&!source.deposits)){dataError('未找到这份访客记录，请重新打开数据管理。');return}
   if(!key.endsWith('Backup'))importBook(JSON.stringify(guestData(source)),undefined,source)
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

