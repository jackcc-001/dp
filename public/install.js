'use strict'

// 提前接住浏览器的安装机会，只有用户明确点按时才弹出系统安装窗口。
const HomeScreen=(()=>{
 const standalone=matchMedia('(display-mode: standalone)')
 const dismissedKey='walkbook-hide-install'
 const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
 const chromeOnApple=apple&&/CriOS\//i.test(navigator.userAgent)
 const android=/Android/i.test(navigator.userAgent)
 const embedded=/MicroMessenger|Weibo|QQ\/|XiaoHongShu|BytedanceWebview|; wv\)/i.test(navigator.userAgent)
 let pending=null,installed=false,dismissed=false
 try{dismissed=localStorage.getItem(dismissedKey)==='1'}catch{}
 function available(){
  return !installed&&!standalone.matches&&!navigator.standalone
 }
 function renderBanner(){
  const banner=document.getElementById('installBanner')
  if(!banner)return
  banner.hidden=!available()||dismissed
  if(!banner.hidden)banner.innerHTML=`<div class="install-strip">
   ${btn('install','添加到手机桌面 <span>下次点图标打开</span>','install-link','phone')}
   ${glyph('dismissInstall','close','不再提示添加到桌面')}</div>`
 }
 function dismiss(){
  dismissed=true
  try{localStorage.setItem(dismissedKey,'1')}catch{}
  renderBanner()
 }
 function sync(){
  const install=document.getElementById('installNow')
  if(install)install.hidden=!pending||!available()
  document.querySelectorAll('[data-do="install"]').forEach(button=>button.hidden=!available())
  if(!available()){
   const banner=document.getElementById('installBanner')
   if(banner)banner.hidden=true
  }
 }
 window.addEventListener('beforeinstallprompt',event=>{
  event.preventDefault()
  pending=event
  sync()
 })
 window.addEventListener('appinstalled',()=>{
  pending=null
  installed=true
  sync()
  if(document.getElementById('installNow'))sheet.close()
  tell('已安装带路手帖')
 })
 standalone.addEventListener?.('change',sync)
 function installSteps(){
  const share=icon('share',18)+'「共享」'
  const iosSteps=`<li>向下滑动共享菜单，有「查看更多」就点开，再选<strong>「添加到主屏幕」</strong>。</li>
   <li>如有「作为网页 App 打开」，请开启，然后点「添加」。</li>`
  const safari=['iPhone · Safari',`<li>点底部「…」再选${share}，也可以直接点工具栏的共享图标。</li>${iosSteps}`,
   '找不到「添加到主屏幕」时，在共享菜单底部点「编辑操作」添加。']
  const chrome=['iPhone · Chrome',`<li>点地址栏旁的${share}图标，形状是方框加向上箭头。</li>${iosSteps}`]
  const google=['安卓 · Chrome',`<li>用 Chrome 打开手帖，点右上角「⋮」。</li>
   <li>选<strong>「安装并创建快捷方式」</strong>，再点<strong>「安装」</strong>。</li>
   <li>如果没有「安装」，选「创建快捷方式」，再点「添加」。</li>`,
   '部分版本的入口叫「添加到主屏幕」或「安装应用」。']
  const order=apple?(chromeOnApple?[chrome,safari,google]:[safari,chrome,google]):[google,safari,chrome]
  return order.map(([name,steps,note],i)=>{
   const body=`<ol>${steps}</ol>${note?'<p class="meta">'+note+'</p>':''}`
   return i===0&&(apple||android)?`<section><h3>${name}</h3>${body}</section>`:
    `<details><summary>${name}</summary>${body}</details>`
  }).join('')
 }
 function guide(){
  const address=location.origin+'/'
  const switchTo=apple?'Safari 或 Chrome':android?'Chrome':'手机浏览器'
  modal('添加到手机桌面',`<div class="stack install-guide">
   <div class="inline"><img src="/icon-192.png" width="50" height="50" alt=""><div><h3>带路手帖</h3><p class="sub">下次点桌面图标，直接打开手帖。</p></div></div>
   ${embedded?`<p class="tip">请从右上角菜单选「在浏览器中打开」，或复制下方网址到${switchTo} 打开。</p>`:''}
   <button type="button" class="primary wide" id="installNow" hidden>安装带路手帖</button>
   <p class="sub" id="installResult" role="status"></p>
   <div class="install-steps">${installSteps()}</div>
   <div class="row"><span class="sub">${escapeText(address)}</span><button type="button" id="copyHome" class="secondary">复制网址</button></div>
   <p class="meta">打开手帖需要联网。${account?'如果提示登录，请使用原账号。':'不同浏览器或桌面应用可能不共用访客记录，切换前建议先导出备份。'}</p>
  </div>`)
  const result=get('#installResult'),install=get('#installNow')
  sync()
  install.onclick=async()=>{
   const event=pending
   if(!event)return
   pending=null
   install.hidden=true
   try{
    await event.prompt()
    const choice=await event.userChoice
    result.textContent=choice.outcome==='accepted'?'已提交安装，请稍后查看桌面。':'已取消安装，仍可通过浏览器菜单添加。'
   }catch{result.textContent='可以按下方步骤，从浏览器菜单添加。'}
  }
  get('#copyHome').onclick=async()=>{
   try{await navigator.clipboard.writeText(address);result.textContent='已复制手帖首页网址。'}
   catch{result.textContent='请长按下方网址复制。'}
  }
 }
 return {available,renderBanner,dismiss,guide}
})()
