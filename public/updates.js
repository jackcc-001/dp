'use strict'

// 桌面图标可能只唤醒原来的页面。比较当前网页的构建标记，不读取或上传手帖。
const PageUpdates=(()=>{
 const {version,build}=document.documentElement.dataset
 const validBuild=value=>typeof value==='string'&&/^[a-f0-9]{20}$/.test(value)
 const enabled=validBuild(build)
 let latest=null,pending=null,leaving=false,lastCheck=0,interactions=0
 const different=()=>latest&&latest.build!==build
 const label=()=>latest.version===version?'手帖有更新':'可更新至 V'+latest.version

 function blocked(){
  if(saving||dirty||syncError||(!account&&!storageOk))return '请先确认手帖已保存，再更新。'
  if(feedbackDraft.message.trim())return '意见反馈里还有草稿，请先发送或清空再更新。'
  return ''
 }
 function idle(){
  return !document.hidden&&!sheet.open&&!sheet.oncancel&&!sessionChanged&&!blocked()&&
   (page==='welcome'||page==='walk')&&window.scrollY<10&&
   !document.activeElement?.matches('input,textarea,select,[contenteditable]')
 }
 function display(message=''){
  const banner=get('#updateBanner')
  banner.hidden=!different()
  if(different()){
   get('#updateNote').textContent=message||label()
   get('#updateNow').disabled=!!pending||leaving
  }
  const button=get('#checkUpdate')
  if(button){
   button.disabled=!!pending||leaving
   button.textContent=pending?'检查中…':different()?'立即更新':'检查更新'
   get('#versionResult').textContent=message||(different()?label():'')
  }
 }
 function attachMenu(){
  if(!enabled)return
  const panel=get('#versionPanel')
  panel.hidden=false
  panel.innerHTML=`<div class="row"><span class="sub">当前版本 V${escapeText(version)}</span>
   <button type="button" id="checkUpdate" class="text"></button></div><p class="sub" id="versionResult" role="status"></p>`
  get('#checkUpdate').onclick=()=>check(different()?'apply':'manual')
  display()
 }

 async function fetchRelease(){
  const result=await fetch('/version.json',{
   cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)
  })
  if(!result.ok)throw Error()
  const data=await result.json()
  if(!validBuild(data?.build)||typeof data.version!=='string'||!/^\d+\.\d+\.\d+$/.test(data.version))throw Error()
  return data
 }

 async function check(mode){
  if(!enabled||leaving||document.hidden||pending)return
  const manual=mode==='manual'||mode==='apply'
  if(mode==='resume'&&Date.now()-lastCheck<10000)return
  lastCheck=Date.now()
  const start=interactions
  const auto=mode==='resume'&&idle()
  const menu=sheet.open?get('#checkUpdate'):null
  pending=fetchRelease()
  display()
  try{latest=await pending}
  catch{
   pending=null
   display(manual?'暂时无法检查更新，请联网后重试。':'')
   return
  }
  pending=null
  if(!different()){display(manual?'已是最新版本。':'');return}
  const url=new URL(location.href)
  // 请求往返期间可能已经开始填单或切到别的页面。旧首页未更新时不循环跳转。
  const untouched=start===interactions&&!document.hidden
  const sameView=menu?sheet.open&&menu===get('#checkUpdate'):!sheet.open
  const apply=mode==='apply'&&untouched&&sameView&&!sheet.oncancel
  const automatic=auto&&untouched&&idle()&&!url.searchParams.has('wbBuild')
  if(!apply&&!automatic){display();return}
  const warning=blocked()
  if(warning||navigator.onLine===false){display(warning||'请联网后再更新。');return}
  leaving=true
  display('正在更新…')
  url.searchParams.set('wbBuild',latest.build)
  try{location.replace(url.href)}
  catch{leaving=false;display('暂时无法打开新版，请稍后重试。')}
 }

 function start(){
  if(!enabled)return
  const url=new URL(location.href)
  const target=url.searchParams.get('wbBuild')
  if(target===build){
   url.searchParams.delete('wbBuild')
   try{history.replaceState(history.state,'',url.href)}catch{} // 部分内置浏览器限制修改地址
  }
  get('#updateNow').onclick=()=>check('apply')
  const touched=()=>{interactions++}
  for(const event of ['pointerdown','keydown','input'])document.addEventListener(event,touched,true)
  document.addEventListener('visibilitychange',()=>{
   if(document.hidden)touched()
   else check('resume')
  })
  window.addEventListener('pageshow',event=>{if(event.persisted)check('resume')})
  window.addEventListener('online',()=>check('online'))
  // 已经带着更新标记启动过一次时，只提示下一次更新，避免相邻部署来回跳转。
  check(target?'verify':'resume')
 }
 return {start,attachMenu}
})()
