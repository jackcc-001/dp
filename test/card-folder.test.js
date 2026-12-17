'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm')
const {readFileSync}=require('node:fs')
const folderSource=readFileSync(require.resolve('../public/card-folder.js'),'utf8')
const app=readFileSync(require.resolve('../public/app.js'),'utf8')
const source=folderSource+'\n'+app.slice(app.indexOf('function pictureControls('),app.indexOf('async function pickPicture('))
const error=name=>Object.assign(Error(name),{name})

function phone(){
 const records=new Map(),files=new Map(),picks=[],requests=[],downloads=[],single=[]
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
 const state={window,indexedDB,account:'',sessionChanged:false,sheet:{open:true},crypto,TextEncoder,setTimeout,clearTimeout,
  navigator:{userAgent:'Android Chrome'},btn:(id,label,kind)=>id+' '+label+' '+kind}
 const api=runInNewContext(source+'\n;({CardFolder,pictureControls})',state)
 async function open(data='第一张'){
  const nodes={},summary={},note={},hint={},blob=new Blob([data],{type:'image/png'})
  const panel={querySelector:s=>s==='summary'?summary:note}
  for(const id of ['folderSave','folderChoose','folderForget','savePng','pickPng','sharePng']){
   nodes[id]={disabled:['folderSave','folderChoose'].includes(id),hidden:['folderForget','folderChoose'].includes(id)}
  }
  nodes.savePng.onclick=()=>downloads.push(blob)
  nodes.pickPng.onclick=()=>single.push(blob)
  const controls={isConnected:true,querySelectorAll:()=>Object.values(nodes),
   querySelector:s=>s==='.card-folder'?panel:s==='.meta'?hint:nodes[s.slice(9,-1)]}
  const pending=api.CardFolder.bind(controls,blob,'东京可约-樱花.png')
  assert.equal(nodes.folderSave.disabled,true)
  await pending
  assert.equal(nodes.savePng.disabled,false)
  assert.equal(nodes.folderSave.disabled,false)
  return {...nodes,hint,controls,summary,blob,panel}
 }
 return {records,files,picks,requests,downloads,single,folder,state,open,api}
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
 next.savePng.onclick()
 assert.deepEqual(downloads,[next.blob])
 await next.folderForget.onclick()
 assert.equal(records.size,0)
 assert.equal(files.size,2)
 assert.equal((await open()).savePng.hidden,false)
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
 view.savePng.onclick()
 assert.deepEqual(downloads,[view.blob])
 assert.equal(files.size,0)
})
