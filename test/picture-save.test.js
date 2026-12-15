'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')

const app=readFileSync(join(__dirname,'../public/app.js'),'utf8')
const source=app.slice(app.indexOf('let previewUrl='),app.indexOf('function returnCard()'))

function picture(device={},filename='可约卡.png',feature='poster'){
 const calls=[],downloads=[],uses=[],revoked=[]
 const navigator={userAgent:'iPhone',canShare:()=>true,share:data=>calls.push(data),...device}
 const hint={},download={disabled:true},share={hidden:true}
 const controls={
  querySelector:selector=>({'.meta':hint,'[data-do=savePng]':download,'[data-do=sharePng]':share})[selector],
  classList:{contains:name=>html.includes(name)},append(){}
 }
 const document={createElement:()=>({click(){downloads.push([this.href,this.download])},remove(){}})}
 const sheet={open:true,querySelector:()=>controls}
 const canvas={
  isConnected:true,getAttribute:()=>'卡片预览',before(node){this.above=node===controls},
  toBlob(fn,type){this.finish=()=>fn(new Blob(['png'],{type}))},replaceWith(img){this.preview=img}
 }
 const actions=runInNewContext(source+'\n;({pictureControls,presentPicture,releasePreview})',{
  navigator,document,sheet,File,Image:class {},recordUse:key=>uses.push(key),
  URL:{createObjectURL:()=>'blob:preview',revokeObjectURL:url=>revoked.push(url)},
  FavoritePhotos:{disconnect(){}},btn:(key,label,style)=>[key,label,style].join(' ')
 })
 const html=actions.pictureControls()
 actions.presentPicture(canvas,filename,feature)
 return {html,hint,share,download,canvas,navigator,calls,downloads,uses,revoked,actions,sheet}
}

test('iPhone 和 iPad 先显示存到相册，点按时立即交给系统一张 PNG，不附带网址或文字',async()=>{
 for(const device of [{userAgent:'iPhone Safari'},{userAgent:'iPhone CriOS/145'},{userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:5}]){
  const view=picture(device)
  assert.match(view.html,/sharePng 存到相册 primary.*savePng 下载文件 plain/)
  assert.equal(view.canvas.above,true)
  assert.equal(view.download.disabled,true)
  view.canvas.finish()
  assert.deepEqual(view.uses,['poster'])
  assert.equal(view.calls.length,0)
  assert.equal(view.share.hidden,false)
  assert.match(view.hint.textContent,/共享菜单.*存储图像.*长按/)
  const pending=view.share.onclick()
  assert.equal(view.calls.length,1)
  assert.equal(view.share.disabled,true)
  await view.share.onclick()
  await pending
  assert.equal(view.calls.length,1)
  assert.deepEqual(Object.keys(view.calls[0]),['files'])
  const files=view.calls[0].files
  assert.equal(files.length,1)
  assert.equal(files[0].name,'可约卡.png')
  assert.equal(files[0].type,'image/png')
  assert.equal(await files[0].text(),'png')
  assert.equal(view.share.disabled,false)
  assert.deepEqual(view.downloads,[])
  assert.doesNotMatch(view.hint.textContent,/已保存|已存入/)
 }
})

test('取消或拒绝分享都不自动下载，仍可长按当前预览、重试或主动下载回程卡',async()=>{
 const view=picture({},'回程卡.png','returncard')
 view.canvas.finish()
 for(const name of ['AbortError','NotAllowedError']){
  view.navigator.share=async()=>{throw Object.assign(Error(),{name})}
  await view.share.onclick()
  assert.equal(view.share.disabled,false)
  assert.doesNotMatch(view.hint.textContent,/已保存|已存入/)
  assert.match(view.hint.textContent,name==='AbortError'?/存储图像/:/无法分享.*长按/)
 }
 assert.deepEqual(view.uses,['returncard'])
 assert.deepEqual(view.downloads,[])
 assert.equal(view.canvas.preview.src,'blob:preview')
 view.download.onclick()
 assert.deepEqual(view.downloads,[['blob:preview','回程卡.png']])
 assert.match(view.hint.textContent,/文件/)
 view.actions.releasePreview()
 assert.deepEqual(view.revoked,['blob:preview'])
})

test('分享接口不可用时保留预览和文件下载，安卓和电脑仍优先下载 PNG',()=>{
 for(const device of [{share:undefined},{canShare:()=>false},{canShare(){throw Error()}}]){
  const view=picture(device)
  view.canvas.finish()
  assert.equal(view.share.hidden,true)
  assert.equal(view.download.disabled,false)
  assert.match(view.hint.textContent,/长按下图/)
  view.download.onclick()
  assert.equal(view.downloads.length,1)
 }
 for(const userAgent of ['Android Chrome','Macintosh Safari']){
  const view=picture({userAgent})
  view.canvas.finish()
  assert.match(view.html,/savePng 下载 PNG primary.*sharePng 系统分享 secondary/)
  assert.ok(!view.canvas.above)
  assert.equal(view.share.hidden,false)
 }
})

test('关闭卡片后才完成的图片不会替换新内容或上报使用',()=>{
 const view=picture()
 view.sheet.open=false
 view.canvas.finish()
 assert.equal(view.canvas.preview,undefined)
 assert.deepEqual(view.uses,[])
})
