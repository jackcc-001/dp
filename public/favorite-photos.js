'use strict'

// 手帖只存照片编号。访客图片始终留在 IndexedDB，账号图片按需读取。
const FavoritePhotos=(()=>{
 const limit=160*1024
 const cache=new WeakMap()
 let store,observer
 function disconnect(){
  observer?.disconnect()
  observer=null
 }
 function guestPhoto(id,mode,value){
  if(!store)store=new Promise((resolve,reject)=>{
   const request=indexedDB.open('walkbook-place-photos',1)
   request.onupgradeneeded=()=>request.result.createObjectStore('images')
   request.onsuccess=()=>{
    const database=request.result
    database.onversionchange=()=>{database.close();store=null}
    database.onclose=()=>{store=null}
    resolve(database)
   }
   request.onblocked=()=>reject(Error('请先关闭其他手帖页面。'))
   request.onerror=()=>reject(request.error)
  }).catch(error=>{store=null;throw error})
  return store.then(database=>new Promise((resolve,reject)=>{
   const tx=database.transaction('images',mode==='get'?'readonly':'readwrite')
   const images=tx.objectStore('images')
   const request=mode==='add'?images.add(value,id):images[mode](id)
   tx.oncomplete=()=>resolve(request.result)
   tx.onabort=()=>reject(tx.error)
  }))
 }
 function remember(book,id,image){
  if(!cache.has(book))cache.set(book,new Map())
  const recent=cache.get(book)
  recent.set(id,image)
  if(recent.size>12)recent.delete(recent.keys().next().value)
 }
 async function read(id){
  if(sessionChanged)throw Error('账号已切换，请重新打开手帖。')
  const book=db
  const cached=cache.get(book)?.get(id)
  if(cached)return cached
  const image=account?(await api('favorite-photo?photoId='+id)).image:await guestPhoto(id,'get')
  if(!image||book!==db||sessionChanged||!image.startsWith('data:image/jpeg;base64,'))throw Error('照片暂时无法打开。')
  remember(book,id,image)
  return image
 }
 async function put(photo){
  const owner=account,book=db
  if(sessionChanged)throw Error('账号已切换，请重新打开手帖。')
  if(owner)await api('favorite-photo',{account:owner,photoId:photo.id,image:photo.image})
  else{
   try{await guestPhoto(photo.id,'add',photo.image)}
   catch{throw Error('这台设备暂时存不下照片。可以去掉照片，先保存文字。')}
  }
  if(owner!==account||book!==db||sessionChanged)throw Error('手帖已切换，请重新打开收藏。')
  remember(book,photo.id,photo.image)
 }
 function discard(id){
  if(!id||db.favorites.some(place=>place.details?.photoId===id))return
  cache.get(db)?.delete(id)
  if(!account&&storageOk)guestPhoto(id,'delete').catch(()=>tell('地点已更新，旧照片未能从本机清除。'))
 }
 // 解码后重绘，压到长边 1280 以内。只保存重新编码的 JPEG，不传原文件及其定位信息。
 async function prepare(file){
  if(!file.size||file.size>24*1024*1024)throw Error('请选择一张 24 MB 以内的照片。')
  if(file.type&&!/^image\/(jpeg|png|webp|heic|heif|avif)$/i.test(file.type))throw Error('请换用 JPG、PNG 或手机拍摄的照片。')
  const src=URL.createObjectURL(file),image=new Image(),canvas=document.createElement('canvas')
  try{
   image.src=src
   await image.decode()
   const w=image.naturalWidth,h=image.naturalHeight
   if(!w||!h)throw Error()
   for(const edge of [1280,960,720,480]){
    const scale=Math.min(1,edge/Math.max(w,h))
    canvas.width=Math.max(1,Math.round(w*scale))
    canvas.height=Math.max(1,Math.round(h*scale))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='white'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(image,0,0,canvas.width,canvas.height)
    for(const quality of [.81,.62]){
     const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality))
     if(!blob||blob.type!=='image/jpeg'||blob.size>limit)continue
     const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result)
      reader.onerror=()=>reject(reader.error)
      reader.readAsDataURL(blob)
     })
     const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
     return {id,image:data}
    }
   }
  }catch{}finally{URL.revokeObjectURL(src);canvas.width=canvas.height=0}
  throw Error('这张照片无法处理，请换一张 JPG 或 PNG，也可以只保存文字。')
 }

 function fields(){
  return `<div class="photo-field">
   <div class="row"><strong>地点照片</strong><button class="text" type="button" id="clearPicture" hidden>移除照片</button></div>
   <img alt="收藏照片预览" hidden>
   <div class="pair">
    <button type="button" class="secondary" id="takePicture">${icon('camera',18)}拍一张</button>
    <button type="button" class="plain" id="pickPicture">从相册选</button>
   </div>
   <input type="file" hidden accept="image/*" capture="environment" id="photoCamera">
   <input type="file" hidden accept="image/*" id="photoAlbum">
   <p class="meta" role="status"></p>
   <p class="meta">${account?'每处 1 张，保存时压缩上传。账号最多存 100 张。':'照片只存在此浏览器，不随访客记录上传。'}请避开人脸和证件。</p>
  </div>`
 }
 function attach(node,existing){
  let pending=null,id=existing,version=0,reading=false
  const root=node.querySelector('.photo-field'),img=root.querySelector('img')
  const status=root.querySelector('[role=status]'),remove=root.querySelector('#clearPicture')
  const submit=node.querySelector('[type=submit]')
  const active=token=>token===version&&node.isConnected&&sheet.open
  function preview(image,message=''){
   if(image)img.src=image
   else img.removeAttribute('src')
   img.hidden=!image
   status.textContent=message
   remove.hidden=!id
  }
  if(id){
   status.textContent='正在读取照片…'
   read(id).then(image=>{if(active(0))preview(image)})
    .catch(()=>{if(active(0))preview(null,'照片暂时无法显示，保存文字会保留原图。')})
  }
  remove.onclick=()=>{
   version++
   id=pending=null
   submit.disabled=reading=false
   preview(null,existing?'保存后移除原照片。':'')
  }
  for(const [button,input] of [['takePicture','photoCamera'],['pickPicture','photoAlbum']]){
   const picker=root.querySelector('#'+input)
   root.querySelector('#'+button).onclick=()=>picker.click()
   picker.onchange=async()=>{
    const file=picker.files[0]
    if(!file)return
    picker.value=''
    const token=++version
    submit.disabled=reading=true
    status.textContent='正在压缩照片…'
    try{
     const photo=await prepare(file)
     if(!active(token))return
     pending=photo
     id=photo.id
     preview(photo.image,'预览已就绪，点「保存收藏」后生效。')
    }catch(error){
     if(active(token)){
      status.textContent=error.message+(id?' 原图已保留。':'')
      remove.hidden=!id
     }
    }finally{if(active(token))submit.disabled=reading=false}
   }
  }
  return async()=>{
   if(reading)throw Error('照片还在处理中。')
   if(pending){
    if(account&&!existing&&db.favorites.filter(item=>item.details?.photoId).length>=100){
     throw Error('每个账号最多保存 100 张收藏照片。请先移除不需要的照片，或只保存文字。')
    }
    status.textContent=account?'正在上传照片…':'正在存到本机…'
    try{await put(pending)}finally{status.textContent=''}
   }
   return id
  }
 }

 function thumbnails(parent){
  disconnect()
  async function load(img){
   if(!img.isConnected)return
   try{
    const image=await read(img.dataset.photo)
    if(img.isConnected)img.src=image
   }catch{img.alt='加载失败'}
  }
  const images=parent.querySelectorAll('[data-photo]')
  if(!images.length)return
  if(typeof IntersectionObserver!=='function'){images.forEach(load);return}
  observer=new IntersectionObserver(entries=>{
   if(!observer)return
   for(const {target,isIntersecting} of entries)if(isIntersecting){observer.unobserve(target);load(target)}
  },{root:sheet,rootMargin:'100px'})
  images.forEach(img=>observer.observe(img))
 }
 return {fields,attach,read,discard,thumbnails,disconnect}
})()
