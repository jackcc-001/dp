'use strict'

// 自动更新只接续浏览位置。手帖和权限始终来自新页面本次启动读取的会话。
const UpdateView=(()=>{
 const {build}=document.documentElement.dataset
 const key='walkbook-update-view'
 const desktop=()=>navigator.standalone||window.matchMedia?.('(display-mode: standalone)').matches
 const pages=['welcome','walk','plan','trips','bill','bills']
 const validBuild=text=>typeof text==='string'&&/^[a-f0-9]{20}$/.test(text)
 const validMonth=text=>typeof text==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(text)
 const validDay=text=>typeof text==='string'&&/^\d{4}-\d\d-\d\d$/.test(text)&&
  Number.isFinite(Date.parse(text))&&new Date(text).toISOString().slice(0,10)===text
 let owner,ready,tag=''

 // 桌面窗口可能被系统回收。只在本机比对所属账号，不在长期存储里留下登录名。
 function bind(name){
  if(name===owner)return ready
  owner=name
  tag=name?'':'guest'
  ready=null
  if(name&&desktop()){
   ready=(async()=>{
    try{
     const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('walkbook-view/'+name))
     if(owner===name)tag=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
    }catch{} // 无法确认账号时只支持同一标签内接续。
   })()
  }
  return ready
 }
 function capture(){
  const view={build,page,y:window.scrollY}
  if(page==='plan')view.day=day
  if(page==='walk'||page==='bill')view.id=trip()?.id
  for(const kind of ['trips','bills']){
   const {mode,month}=filters[kind]
   view[kind]={mode,month}
  }
  if(sheet.open){
   if(get('#checkUpdate'))view.menu=true
   else if(account){
    view.report=Monthly.activeMonth()
    view.card=!!get('#monthlyBack')
   }
   view.top=sheet.scrollTop
  }
  return view
 }
 function remember(target){
  // 搜索词可能含客人姓名，仅在同一标签跳转时短暂使用。
  try{
   const view=capture()
   view.trips.query=filters.trips.query
   view.bills.query=filters.bills.query
   window.sessionStorage.setItem(key,JSON.stringify({...view,account,target}))
   return true
  }catch{return false}
 }
 function background(safe){
  if(!desktop())return
  try{
   if(!safe||!tag||owner!==account)localStorage.removeItem(key)
   else localStorage.setItem(key,JSON.stringify({...capture(),tag}))
  }catch{} // 存储不可用时不影响手帖。
 }
 function consume(store){
  try{
   const value=window[store].getItem(key)
   if(value)window[store].removeItem(key)
   return JSON.parse(value)
  }catch{return null}
 }
 async function take(name){
  await bind(name)
  const tab=consume('sessionStorage')
  const saved=desktop()&&consume('localStorage')
  const target=new URL(location.href).searchParams.get('wbBuild')
  if(target)return validBuild(target)&&validBuild(tab?.build)&&tab.target===target&&tab.account===name?tab:null
  // 普通同版本启动仍由手帖决定今天优先展示哪一单。
  if(tag&&saved?.tag===tag&&saved.build!==build&&validBuild(saved.build)){
   for(const kind of ['trips','bills'])if(typeof saved[kind]?.query==='string')delete saved[kind].query
   return saved
  }
 }
 function select(view){
  if(!pages.includes(view?.page)||!account&&!storageOk)return
  for(const kind of ['trips','bills']){
   const from=view[kind],dest=filters[kind]
   if(!from)continue
   const modes=kind==='bills'?['all','paid','due']:['all','upcoming']
   if(account)modes.push('past')
   if(account&&kind==='trips'&&db.trips.some(t=>t.cancelled))modes.push('cancelled')
   if(modes.includes(from.mode))dest.mode=from.mode
   if(validMonth(from.month))dest.month=from.month
   if(typeof from.query==='string')dest.query=from.query.slice(0,80)
  }
  page=view.page
  if(page==='plan'&&validDay(view.day))day=view.day
  if(page==='walk'||page==='bill'){
   const selected=db.trips.find(t=>t.id===view.id)
   if(!selected||!account&&(Book.isPast(selected)||isDemo(selected.id))){
    page=page==='bill'?'bills':'trips'
    return
   }
   db.id=selected.id
  }
  return ()=>{
   if(Number.isFinite(view.y))window.scrollTo(0,Math.max(0,view.y))
   if(view.menu===true)accountMenu()
   else if(page==='bills'&&account&&validMonth(view.report)){
    // 刚启动时已读取一次会话，只有完整手帖能直接恢复月报或月度小卡。
    if(completeBook)Monthly.open(view.report,view.card===true)
    else showMonthlyReport(view.report)
   }
   if(sheet.open&&Number.isFinite(view.top))sheet.scrollTop=Math.max(0,view.top)
  }
 }
 return {bind,take,remember,background,select}
})()
