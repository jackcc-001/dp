'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm')
const {readFileSync}=require('node:fs')
const folderSource=readFileSync(require.resolve('../public/card-folder.js'),'utf8')
const app=readFileSync(require.resolve('../public/app.js'),'utf8')
const source=folderSource+'\n'+app.slice(app.indexOf('function pictureControls('),app.indexOf('async function pickPicture('))
const error=name=>Object.assign(Error(name),{name})

function phone(preferences=new Map()){
 const records=new Map(),files=new Map(),picks=[],requests=[],downloads=[],single=[]
 const localStorage={getItem:k=>preferences.get(k)??null,setItem:(k,v)=>preferences.set(k,v),removeItem:k=>preferences.delete(k)}
 const folder={
  name:'Pictures',permission:'granted',
  async queryPermission(){return this.permission},
  async requestPermission(mode){requests.push(mode);return this.permission},
  async getFileHandle(name,options){
   if(!options?.create){
    if(files.has(name))return {name}
    throw error('NotFoundError')
   }
   assert.ok(!files.has(name))
   return {createWritable:async()=>{
    let image
    return {write:data=>{image=data},close:()=>{
     if(folder.fail)throw error('AbortError')
     files.set(name,image)
    },abort(){}}
   }}
  }
 }
 const indexedDB={open(){
  const request={result:{
   close(){},transaction(){
    const tx={objectStore:()=>({
     get:key=>({result:records.get(key)}),
     put:(entry,key)=>records.set(key,entry),
     delete:key=>records.delete(key)
    })}
    queueMicrotask(()=>tx.oncomplete?.())
    return tx
   }
  }}
  queueMicrotask(()=>request.onsuccess())
  return request
 }}
 const window={showSaveFilePicker(){},async showDirectoryPicker(options){picks.push(options);return folder}}
 const state={window,indexedDB,localStorage,account:'',sessionChanged:false,sheet:{open:true},crypto,TextEncoder,setTimeout,clearTimeout,
  navigator:{userAgent:'Android Chrome'},btn:(id,label,kind)=>id+' '+label+' '+kind}
 const api=runInNewContext(source+'\n;({CardFolder,pictureControls})',state)
 async function open(data='第一张'){
  const nodes={},summary={},note={},hint={},blob=new Blob([data],{type:'image/png'})
  const panel=window.showDirectoryPicker?{querySelector:s=>s==='summary'?summary:note}:null
  for(const id of ['folderSave','folderChoose','folderForget','savePng','pickPng','sharePng','usePicker']){
   if(!panel&&id.startsWith('folder'))continue
   nodes[id]={lastChild:{},disabled:['folderSave','folderChoose'].includes(id),hidden:['folderForget','folderChoose','usePicker'].includes(id)}
  }
  nodes.savePng.onclick=()=>downloads.push(blob)
  nodes.pickPng.onclick=()=>single.push(blob)
  const controls={isConnected:true,querySelectorAll:()=>Object.values(nodes),
   querySelector:s=>s==='.card-folder'?panel:s==='.meta'?hint:nodes[s.slice(9,-1)]}
  const pending=api.CardFolder.bind(controls,blob,'东京可约-樱花.png')
  const primary=nodes.folderSave||nodes.pickPng
  assert.equal(primary.disabled,true)
  await pending
  assert.equal(nodes.savePng.disabled,false)
  assert.equal(primary.disabled,false)
  return {...nodes,primary,hint,controls,summary,blob,panel}
 }
 return {records,files,picks,requests,downloads,single,folder,state,open,api,preferences}
}

test('安卓主按钮直接保存，高级选项保留单次另存、普通下载和更换位置',()=>{
 const {api,state}=phone()
 const html=api.pictureControls(true)
 for(const label of ['保存高清图','分享原图','其他保存方式','仅这次另存','普通下载','忘记文件夹'])assert.ok(html.includes(label))
 assert.match(html,/folderSave 保存高清图 primary.*分享原图/)
 assert.doesNotMatch(html,/新建|folderSave.*下载高清图/)
 assert.doesNotMatch(api.pictureControls(),/folderSave/)
 for(const userAgent of ['iPhone Safari','Windows Chrome']){
  state.navigator.userAgent=userAgent
  assert.doesNotMatch(api.pictureControls(true),/folderSave/)
 }
 state.navigator.userAgent='Android Chrome'
 delete state.window.showDirectoryPicker
 assert.match(api.pictureControls(true),/pickPng 保存高清图 primary/)
 assert.doesNotMatch(api.pictureControls(true),/folderSave/)
})

test('首次选择建议图片目录，重开直接新增同名主题的高清图，忘记位置不删除文件',async()=>{
 const {open,picks,requests,files,records,downloads}=phone()
 const first=await open()
 assert.equal(first.folderSave.hidden,false)
 assert.equal(first.panel.open,false)
 assert.match(first.hint.textContent,/图片.*允许读写/)
 assert.equal(first.folderChoose.hidden,true)
 assert.equal(picks.length,0)
 const saving=first.folderSave.onclick()
 // 必须在点按中同步弹系统选择器，不等第二次确认或任何异步操作。
 assert.equal(picks.length,1)
 assert.equal(picks[0].mode,'readwrite')
 assert.equal(picks[0].startIn,'pictures')
 assert.ok(!('id' in picks[0]))
 await saving
 assert.equal(records.size,1)
 assert.equal(first.folderSave.hidden,false)
 const next=await open('新图')
 assert.equal(next.folderSave.hidden,false)
 assert.match(next.hint.textContent,/Pictures/)
 await Promise.all([next.folderSave.onclick(),next.folderSave.onclick()])
 assert.equal(picks.length,1)
 assert.equal(requests.length,0)
 assert.deepEqual([...files.values()],[first.blob,next.blob])
 for(const name of files.keys())assert.match(name,/^东京可约-樱花-[0-9a-f]+\.png$/)
 await next.savePng.onclick()
 assert.deepEqual(downloads,[next.blob])
 assert.equal(next.primary.lastChild.textContent,'下载高清图')
 await next.folderForget.onclick()
 assert.equal(records.size,0)
 assert.equal(files.size,2)
 const reopened=await open()
 assert.equal(reopened.primary.lastChild.textContent,'下载高清图')
 reopened.usePicker.onclick()
 assert.equal(reopened.savePng.hidden,false)
 await first.folderSave.onclick()
 assert.equal(files.size,2)
 assert.equal(first.folderForget.hidden,true)
 assert.equal(picks.length,1)
})

test('首次取消会展开备用入口，不记目录、不下载、不写文件，重试能选现有目录',async()=>{
 const {open,state,records,files,downloads,folder}=phone()
 const view=await open()
 state.window.showDirectoryPicker=async()=>{throw error('AbortError')}
 await view.folderSave.onclick()
 assert.equal(view.panel.open,true)
 assert.equal(view.folderSave.disabled,false)
 assert.equal(records.size+files.size+downloads.length,0)
 state.window.showDirectoryPicker=async()=>folder
 await view.folderSave.onclick()
 assert.equal(files.size,1)
 assert.equal(records.size,1)
 assert.equal(view.panel.open,false)
 assert.equal(view.folderChoose.hidden,false)
})

test('同机访客和不同账号不会共用位置，手帖切换或预览替换后不写旧图',async()=>{
 const {open,state,files,records}=phone()
 state.account='example-owner'
 await (await open()).folderSave.onclick()
 assert.equal(records.size,1)
 assert.ok(![...records.keys()][0].includes('example-owner'))
 state.account=''
 assert.equal((await open()).folderForget.hidden,true)
 state.account='another'
 assert.equal((await open()).folderForget.hidden,true)
 state.account='example-owner'
 const old=await open()
 assert.equal(old.folderForget.hidden,false)
 state.sessionChanged=true
 await old.folderSave.onclick()
 state.sessionChanged=false
 old.controls.isConnected=false
 await old.folderSave.onclick()
 assert.equal(files.size,1)
})

test('取消选目录、权限失效或写入未完成均不误报成功，不静默下载或改动旧图',async()=>{
 const {open,state,folder,records,requests,files,downloads,single}=phone()
 const first=await open()
 await first.folderSave.onclick()
 const next=await open('另外一张')
 state.window.showDirectoryPicker=async()=>{throw error('AbortError')}
 await next.folderChoose.onclick()
 assert.doesNotMatch(next.hint.textContent,/已保存/)
 folder.permission='denied'
 await next.folderSave.onclick()
 assert.equal(requests[0].mode,'readwrite')
 assert.match(next.hint.textContent,/未能保存/)
 assert.equal(next.panel.open,true)
 folder.permission='granted'
 folder.fail=true
 await next.folderSave.onclick()
 assert.match(next.hint.textContent,/未能保存/)
 assert.equal(next.folderSave.disabled,false)
 assert.equal(records.size,1)
 assert.deepEqual(downloads,[])
 assert.deepEqual([...files.values()],[first.blob])
 state.indexedDB.open=()=>{throw error('SecurityError')}
 const unsupported=await open()
 assert.equal(unsupported.folderChoose.hidden,true)
 assert.equal(unsupported.savePng.hidden,false)
 assert.equal(unsupported.pickPng.hidden,true)
 unsupported.folderSave.onclick()
 assert.deepEqual(single,[unsupported.blob])
})

test('读取位置超时也能普通下载，未读取到常用目录时不在后台写图',async()=>{
 const {open,state,files,downloads}=phone()
 state.indexedDB.open=()=>({})
 state.setTimeout=fn=>setTimeout(fn,1)
 const view=await open()
 assert.equal(view.folderChoose.hidden,true)
 await view.savePng.onclick()
 assert.deepEqual(downloads,[view.blob])
 assert.equal(files.size,0)
})

test('拒绝授权后明确选普通下载，本次同步下载，重开和另一页都不再请求权限',async()=>{
 const phoneA=phone()
 const {open,state,picks,requests,downloads,preferences}=phoneA
 const earlier=await open()
 const view=await open('主图')
 state.window.showDirectoryPicker=async()=>{throw error('AbortError')}
 await view.primary.onclick()
 assert.equal(preferences.size,0)
 assert.equal(view.panel.open,true)
 const saving=view.savePng.onclick()
 assert.deepEqual(downloads,[view.blob])
 await saving
 assert.equal(view.primary.lastChild.textContent,'下载高清图')
 assert.equal(view.usePicker.hidden,false)
 assert.equal(view.savePng.hidden,true)
 assert.match(view.hint.textContent,/已记住普通下载/)
 await earlier.primary.onclick()
 assert.deepEqual(downloads,[view.blob,earlier.blob])
 assert.equal(picks.length+requests.length,0)
 const again=phone(preferences)
 const reopened=await again.open('新图')
 assert.match(reopened.hint.textContent,/普通下载/)
 await reopened.primary.onclick()
 assert.deepEqual(again.downloads,[reopened.blob])
 assert.equal(again.picks.length+again.requests.length+again.single.length,0)
 reopened.usePicker.onclick()
 assert.equal(preferences.size,0)
 assert.equal(again.picks.length,0)
 await reopened.primary.onclick()
 assert.equal(again.picks.length,1)
 assert.equal(again.files.size,1)
})

test('普通下载按账号和访客隔离。仅这次另存不改变偏好，旧目录可恢复且不会被自动授权',async()=>{
 const {state,open,preferences,records,folder,requests,picks,downloads,single,files}=phone()
 state.account='example-owner'
 const first=await open()
 await first.primary.onclick()
 const saved=[...records.values()][0]
 folder.permission='denied'
 await first.savePng.onclick()
 assert.ok(![...preferences.keys()][0].includes('example-owner'))
 assert.equal([...records.values()][0],saved)
 state.account=''
 assert.equal((await open()).usePicker.hidden,true)
 state.account='second'
 assert.equal((await open()).usePicker.hidden,true)
 state.account='example-owner'
 const next=await open('下一张')
 await next.pickPng.onclick()
 assert.deepEqual(single,[next.blob])
 await next.primary.onclick()
 assert.equal(picks.length,1)
 assert.equal(requests.length,0)
 assert.equal(files.size,1)
 assert.deepEqual(downloads,[first.blob,next.blob])
 next.usePicker.onclick()
 assert.match(next.hint.textContent,/Pictures/)
 folder.permission='granted'
 await next.primary.onclick()
 assert.equal(files.size,2)
 assert.equal(picks.length,1)
})

test('仅支持单文件保存的安卓也可记住普通下载，选择恢复后才再开选择器',async()=>{
 const {state,open,single,downloads}=phone()
 delete state.window.showDirectoryPicker
 const first=await open()
 await first.savePng.onclick()
 const next=await open()
 await next.primary.onclick()
 assert.deepEqual(downloads,[first.blob,next.blob])
 assert.equal(single.length,0)
 next.usePicker.onclick()
 await next.primary.onclick()
 assert.deepEqual(single,[next.blob])
})

test('偏好写入受限时只记在本页，换背景后仍可继续普通下载',async()=>{
 const {state,open,preferences,picks,requests,downloads}=phone()
 state.localStorage.setItem=()=>{throw error('QuotaExceededError')}
 const view=await open()
 await view.savePng.onclick()
 assert.match(view.hint.textContent,/本页.*无法长期记住/)
 assert.equal(preferences.size,0)
 const next=await open('换背景')
 await next.primary.onclick()
 assert.deepEqual(downloads,[view.blob,next.blob])
 assert.equal(picks.length+requests.length,0)
})
