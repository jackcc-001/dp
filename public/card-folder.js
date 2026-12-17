'use strict'

// 仅安卓可约卡按需使用。文件夹句柄留在此浏览器，账号、访客相互隔离。
const CardFolder=(()=>{
 function options(canPick,normal){
  return `<details class="card-folder">
   <summary>其他保存方式</summary>
   <p>手帖只新增可约卡。想跳过文件夹授权，可用普通下载。</p>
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
  const save=button('folderSave'),choose=button('folderChoose'),forget=button('folderForget')
  const download=button('savePng'),pick=button('pickPng')
  const owner=account
  const active=()=>controls.isConnected&&sheet.open&&owner===account&&!sessionChanged
  let key,selected
  function display(entry){
   selected=entry
   choose.hidden=forget.hidden=!entry
   panel.open=false
   panel.querySelector('summary').textContent=entry?'更改保存位置':'其他保存方式'
   hint.textContent=entry?'保存到「'+entry.folder.name+'」':'首次请选「图片」并允许读写。下次会记住位置，无需新建文件夹。'
  }
  function busy(value){
   for(const node of controls.querySelectorAll('button'))node.disabled=value
  }
  // 系统选择器必须在用户点按时立即打开，先读好位置，普通下载始终独立可用。
  let timeout
  try{
   const entry=await Promise.race([
    keyFor(owner).then(id=>{key=id;return store(key)}),
    new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('读取位置超时')),2000)})
   ])
   if(!active())return
   display(entry)
  }catch{
   // 本机存储可能被禁用。保留普通下载和单次另存入口。
   hint.textContent=pick?'浏览器无法记住位置，请确认这次的保存位置。':'浏览器无法记住位置，点保存可直接下载。'
   save.onclick=pick?pick.onclick:download.onclick
   if(pick)pick.hidden=true
   else panel.hidden=true
   save.disabled=false
   return
  }finally{
   clearTimeout(timeout)
  }
  choose.disabled=false
  forget.onclick=async()=>{
   if(!active()||forget.disabled)return
   busy(true)
   try{
    await store(key,'delete')
    display(null)
    hint.textContent='已忘记位置，原图保留。下次保存时再选文件夹。'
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
     if(latest?.token!==selected.token){
      display(latest)
      hint.textContent=latest?'保存位置已变为「'+latest.folder.name+'」，请确认后再存。':'保存位置已清除，请重新选择文件夹。'
      return
     }
     if(!active())return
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
  save.onclick=()=>saveImage(!selected)
  save.disabled=false
 }
 return {options,bind}
})()
