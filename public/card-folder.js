'use strict'

// 仅安卓可约卡按需使用。文件夹句柄留在此浏览器，账号、访客相互隔离。
const CardFolder=(()=>{
 function options(canPick,normal){
  return `<details class="card-folder">
   <summary>其他保存方式</summary>
   <p>选「普通下载」会记住这个选择，以后无需授权文件夹。</p>
   <div class="pair">${btn('folderChoose','更换并保存','secondary','','hidden disabled')}
    ${canPick?btn('pickPng','仅这次另存','plain','','disabled'):''}</div>
   <div class="pair">${normal}${btn('folderForget','忘记文件夹','text','','hidden')}</div>
  </details>`
 }
 async function keyFor(owner){
  if(!owner)return 'guest'
  const data=new TextEncoder().encode('walkbook-card-folder/'+owner)
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
 }
 // 不把偏好放进旧版会当成目录句柄的记录。存储被限制时，同一页面内仍可沿用。
 const temporary=new Map()
 function prefersDownload(owner,key){
  if(temporary.has(owner))return temporary.get(owner)
  try{return !!key&&localStorage.getItem('walkbook-card-download/'+key)==='1'}
  catch{return false}
 }
 function rememberDownload(owner,key,value){
  try{
   if(!key)throw Error()
   if(value)localStorage.setItem('walkbook-card-download/'+key,'1')
   else localStorage.removeItem('walkbook-card-download/'+key)
   temporary.delete(owner)
   return true
  }catch{
   temporary.set(owner,value)
   return false
  }
 }
 // 独立于手帖和收藏照片。只存句柄和用于识别其他页面更改的随机标记。
 async function store(key,operation='get',entry){
  const db=await new Promise((resolve,reject)=>{
   const request=indexedDB.open('walkbook-card-folders',1)
   request.onupgradeneeded=()=>request.result.createObjectStore('folders')
   request.onsuccess=()=>resolve(request.result)
   request.onerror=()=>reject(request.error)
  })
  try{
   return await new Promise((resolve,reject)=>{
    const tx=db.transaction('folders',operation==='get'?'readonly':'readwrite')
    const table=tx.objectStore('folders')
    const request=operation==='put'?table.put(entry,key):table[operation](key)
    tx.oncomplete=()=>resolve(request.result)
    tx.onabort=()=>reject(tx.error)
   })
  }finally{db.close()}
 }
 async function newImage(folder,filename){
  // 同一个日期和主题可以反复导出。只查新文件名是否存在，不枚举或读取已有图片。
  for(let i=0;i<3;i++){
   const name=filename.slice(0,-4)+'-'+crypto.randomUUID().slice(0,8)+'.png'
   try{await folder.getFileHandle(name)}
   catch(error){
    if(error.name!=='NotFoundError')throw error
    return folder.getFileHandle(name,{create:true})
   }
  }
  throw Error('文件名重复')
 }
 async function bind(controls,blob,filename){
  const panel=controls.querySelector('.card-folder'),hint=controls.querySelector('.meta')
  const button=id=>controls.querySelector('[data-do='+id+']')
  const choose=button('folderChoose'),forget=button('folderForget'),resume=button('usePicker')
  const download=button('savePng'),pick=button('pickPng'),save=button('folderSave')||pick
  const direct=download.onclick,single=pick?.onclick
  const owner=account
  const active=()=>controls.isConnected&&sheet.open&&owner===account&&!sessionChanged
  let key,selected,plain=false,folders=!!panel
  const identity=keyFor(owner).catch(()=>null)
  function displayMode(value){
   plain=value
   save.lastChild.textContent=value?'下载高清图':'保存高清图'
   download.hidden=value
   resume.hidden=!value
   resume.textContent=folders?(selected?'恢复原文件夹':'改用文件夹保存'):'改为每次选择位置'
   if(panel){
    panel.open=false
    panel.querySelector('summary').textContent=value?'更改保存方式':selected?'更改保存位置':'其他保存方式'
    panel.querySelector('p').textContent=value?'普通下载使用浏览器的下载位置，不会访问图片文件夹。':'选「普通下载」会记住这个选择，以后无需授权文件夹。'
    choose.hidden=value||!selected
    forget.hidden=!selected
   }
   if(value)hint.textContent='默认使用普通下载，无需授权文件夹。'
   else if(!folders)hint.textContent=pick?'选「普通下载」后，下次不用再选位置。':'点保存可直接下载。'
   else hint.textContent=selected?'保存到「'+selected.folder.name+'」':'首次请选「图片」并允许读写。下次会记住位置，无需新建文件夹。'
  }
  function display(entry){
   selected=entry
   displayMode(plain||prefersDownload(owner,key))
  }
  function busy(value){
   for(const node of controls.querySelectorAll('button'))node.disabled=value
  }
  // 下载和系统选择器都在点按中同步调用。仅主动选择「普通下载」改变偏好。
  save.disabled=true
  download.onclick=async()=>{
   if(!active()||direct()===false)return
   plain=true
   const persisted=rememberDownload(owner,await identity,true)
   if(!active())return
   displayMode(true)
   hint.textContent=persisted?'已记住普通下载，可在「下载」中查找图片。':'本页已改用普通下载，浏览器暂时无法长期记住。'
  }
  resume.onclick=()=>{
   if(!active())return
   const persisted=rememberDownload(owner,key,false)
   displayMode(false)
   if(!persisted)hint.textContent='本页已切换保存方式，浏览器暂时无法长期记住。'
  }
  save.onclick=()=>{
   if(!active()||save.disabled)return
   // 同一账号的另一页也可能刚选过普通下载，不再弹授权窗口。
   if(plain||prefersDownload(owner,key)){
    if(!plain)displayMode(true)
    return direct()
   }
   if(!folders)return single?single():direct()
   return saveImage(!selected)
  }
  // 先读好位置，普通下载始终独立可用。
  let timeout
  try{
   const entry=await Promise.race([
    identity.then(id=>{key=id;return folders&&id?store(id):null}),
    new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('读取位置超时')),2000)})
   ])
   if(!active())return
   if(!key)throw Error()
   display(entry)
  }catch{
   folders=false
   display(null)
   if(panel){
    if(pick)pick.hidden=true
    else panel.hidden=true
   }
   return
  }finally{
   clearTimeout(timeout)
   save.disabled=false
  }
  if(!folders)return
  choose.disabled=false
  forget.onclick=async()=>{
   if(!active()||forget.disabled)return
   busy(true)
   try{
    await store(key,'delete')
    display(null)
    hint.textContent=plain?'已忘记文件夹，仍使用普通下载。':'已忘记位置，原图保留。下次保存时再选文件夹。'
   }catch{hint.textContent='暂时无法忘记文件夹，请稍后再试。'}
   finally{busy(false)}
  }
  async function saveImage(change){
   if(!active()||save.disabled)return
   busy(true)
   let writing=false
   try{
    let folder
    if(change){
     // 首次优先请求「图片」，不复用其他选择器的命名位置。系统决定实际起点。
     folder=await window.showDirectoryPicker({mode:'readwrite',startIn:'pictures'})
    }else{
     folder=selected.folder
     // 另一页可能已更换或忘记这个文件夹，先确认仍然是按钮所指的位置。
     const latest=await store(key)
     if(!active())return
     if(prefersDownload(owner,key)){
      displayMode(true)
      return direct()
     }
     if(latest?.token!==selected.token){
      display(latest)
      hint.textContent=latest?'保存位置已变为「'+latest.folder.name+'」，请确认后再存。':'保存位置已清除，请重新选择文件夹。'
      return
     }
     const mode={mode:'readwrite'}
     if(await folder.queryPermission(mode)!=='granted'&&await folder.requestPermission(mode)!=='granted'){
      throw Error('文件夹未授权')
     }
    }
    if(!active())return
    writing=true
    hint.textContent='正在保存高清图…'
    const file=await newImage(folder,filename)
    await writePictureFile(file,blob)
    if(change){
     const entry={folder,token:crypto.randomUUID()}
     try{
      await store(key,'put',entry)
      display(entry)
     }catch{
      hint.textContent='图片已保存，但未能记住新文件夹。原保存设置未变。'
      return
     }
    }
    hint.textContent='高清图已保存到「'+folder.name+'」。'
   }catch(error){
    if(!writing&&error?.name==='AbortError'){
     if(!selected)panel.open=true
     return
    }
    panel.open=true
    hint.textContent='未能保存，请重新选择文件夹或使用普通下载。'
   }finally{busy(false)}
  }
  choose.onclick=()=>saveImage(true)
 }
 return {options,bind}
})()
