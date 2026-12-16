'use strict'

const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const Book=require('../public/book')
const source=['account','monthly'].map(name=>readFileSync(join(__dirname,'../public/'+name+'.js'),'utf8')).join('\n')
const month='2026-11'
const normal={id:'normal',title:'步行',date:month+'-08',start:540,end:720,done:true,kind:'陪同',
 people:1,region:Book.china,price:800,paid:800,stops:[{title:'车站'}],extras:[],expenses:[{label:'车票',own:true,money:20}]}
const cancelled=(id,cancelDeposit)=>({...normal,id,cancelled:true,paid:50,deposit:{
 amount:130,returned:30,plan:'returned',log:[{mode:'returned',amount:30,at:100}]},cancelDeposit})
function accountData(revision=2){
 const rows=[normal]
 if(revision>1)rows.push(cancelled('retained',{returned:40,retained:60,at:101}),cancelled('later',{pending:true}))
 return {account:'核对测试',complete:true,revision,book:Book.read({...Book.blank(),trips:rows})}
}

// 使用真实的核对、月报渲染和 JSON 下载，窗口与网络回执由测试驱动。
function client(initial=accountData(1)){
 const ui={requests:[],copies:[],nodes:{'#syncStatus':{},'#foot':{}},server:accountData(),retries:0}
 const get=id=>ui.nodes[id]
 const sheet={open:false,querySelector:get,close(){this.open=false}}
 const state={Book,sheet,get,Blob,window:{addEventListener(){}},navigator:{onLine:true},
  document:{hidden:false,documentElement:{dataset:{server:'1'}},addEventListener(){},createElement:()=>({click(){ui.filename=this.download}})},
  today:()=>month+'-30',page:'bills',filters:{bills:{month:'',query:'不匹配任何记录',mode:'paid'}},isDemo:()=>false,
  dayLabel:String,unit:String,escapeText:String,icon:()=>'',btn:(id,label)=>label,
  render(){},tell(){},feedbackDraft:{message:''},PageUpdates:{retry(){ui.retries++}},
  modal(title,html){
   sheet.open=true
   ui.title=title
   ui.html=html
   ui.nodes={'#syncStatus':{},'#foot':{},'#monthlyCard':{}}
   for(const [,id] of html.matchAll(/ id="(\w+)"/g))ui.nodes['#'+id]={remove(){delete ui.nodes['#'+id]}}
  },
  confirmAction(title,message,_label,ok){state.modal(title,message);ui.confirm=ok},
  URL:{createObjectURL(blob){ui.copies.push(blob);return 'blob:mock'}},setTimeout(){},
  initial,request:async path=>{
   ui.requests.push(path)
   if(ui.respond)return ui.respond(path)
   if(path==='revision')return {...ui.server,book:undefined}
   return structuredClone(ui.server)
  }
 }
 const control=runInNewContext(source+`
  account=initial.account;db=Book.read(initial.book);revision=initial.revision;completeBook=completeView(initial)
  api=request;recordUse=()=>{}
  ;({show:showMonthlyReport,export:()=>accountAction('backup'),checkRevision,checkingLedger,
    save,flush,switched(){sessionChanged=true},get db(){return db},get dirty(){return dirty},
    get version(){return revision}})`,state)
 return {ui,control,state,body:()=>get('#monthlyBody').innerHTML,copy:async()=>JSON.parse(await ui.copies.at(-1).text())}
}

test('打开月报先核对，变化时读完整手帖，切换月份与再次打开不重复读取同一版本',async()=>{
 const {control,ui,body}=client()
 await control.show()
 assert.deepEqual(ui.requests,['revision','session'])
 assert.equal(control.version,2)
 assert.deepEqual(control.db.trips,ui.server.book.trips)
 assert.match(body(),/取消行程保留定金<\/dt><dd>60/)
 assert.match(body(),/扣除支出后<\/dt><dd>840/)
 assert.match(body(),/1 笔定金待协商/)
 assert.match(body(),/陪同记录<\/span><strong>1 单/)
 ui.nodes['#monthlyPrev'].onclick()
 await control.show()
 assert.deepEqual(ui.requests,['revision','session','revision'])
 assert.equal(control.checkingLedger(),false)
})

test('导出直接读取账号原件，保留两类取消定金、历史退款、未筛选行程及原有收支',async()=>{
 const {control,ui,copy}=client()
 await control.export()
 assert.deepEqual(ui.requests,['session'])
 assert.match(ui.html,/3 条行程.*已取消 2 条/)
 assert.match(ui.filename,/账号手帖.*需V3\.7\.0/)
 const file=await copy()
 assert.equal(file.version,'3-cancel-deposits')
 assert.deepEqual(Book.read(file),ui.server.book)
 ui.nodes['#saveCopy'].onclick()
 assert.deepEqual(await copy(),file)
 ui.server=accountData(3)
 ui.server.book.trips[2].cancelDeposit={returned:10,retained:90,at:102}
 await control.export()
 assert.deepEqual(Book.read(await copy()),ui.server.book)
 assert.deepEqual(ui.requests,['session','session'])
})

test('断网月报明确提醒，保留切换月份，重连后用完整手帖重算。应急文件仅由本人确认导出',async()=>{
 const {ui,control,state,copy}=client()
 state.navigator.onLine=false
 await control.show()
 assert.match(ui.html,/离线.*金额可能不完整/)
 ui.nodes['#monthlyPrev'].onclick()
 assert.ok(ui.nodes['#monthlyWarning'])
 state.navigator.onLine=true
 await control.checkRevision()
 assert.equal(ui.nodes['#monthlySelect'].value,'2026-10')
 assert.equal(ui.nodes['#monthlyWarning'],undefined)
 assert.equal(control.version,2)
 ui.respond=()=>{throw Error('offline')}
 await control.export()
 assert.match(ui.title,/应急/)
 assert.equal(ui.copies.length,0)
 ui.confirm()
 assert.match(ui.filename,/本机应急备份-未核对/)
 assert.deepEqual(Book.read(await copy()),ui.server.book)
})

test('未确认完整、数据损坏或版本倒退时不覆盖原账，不生成已核对备份',async()=>{
 for(const broken of [{complete:undefined},{revision:2**31+1},{revision:0},{book:{}},{account:undefined}]){
  const {ui,control}=client()
  Object.assign(ui.server,broken)
  await control.export()
  assert.match(ui.title,/应急/)
  assert.equal(ui.copies.length,0)
  assert.equal(control.version,1)
  assert.deepEqual(control.db.trips,[accountData(1).book.trips[0]])
 }
 const {ui,control}=client()
 ui.respond=path=>accountData(path==='revision'?4:3)
 await control.show()
 assert.match(ui.html,/金额可能不完整/)
 assert.equal(control.version,1)
})

test('旧页精简返回不替换已验证的账本。重新取到完整会话时可从旧版本区间恢复',async()=>{
 const {control,ui}=client(accountData())
 ui.server={...accountData(1),revision:2**32+2,complete:undefined}
 await control.checkRevision(true)
 assert.deepEqual(control.db.trips,accountData().book.trips)
 const old=client(ui.server)
 await old.control.show()
 assert.deepEqual(old.ui.requests,['session'])
 assert.equal(old.control.version,2)
 assert.equal(old.control.db.trips.length,3)
 assert.match(old.body(),/取消行程保留定金/)
})

test('保存回执未到时等待最后一笔，失败后原账与未同步修改可导出并重试',async()=>{
 for(const success of [false,true]){
  const {ui,control,copy}=client()
  const job=Promise.withResolvers()
  ui.respond=path=>path==='book'?job.promise:structuredClone(ui.server)
  control.db.trips[0].paid=680
  control.save()
  const done=control.export()
  assert.ok(control.checkingLedger())
  assert.deepEqual(ui.requests,['book'])
  if(success){
   ui.server.book=structuredClone(control.db)
   job.resolve({revision:2})
  }else job.reject(Error('保存失败'))
  await done
  if(success){
   assert.deepEqual(ui.requests,['book','session'])
   assert.match(ui.filename,/账号手帖/)
  }else{
   assert.equal(control.dirty,true)
   assert.deepEqual(ui.requests,['book'])
   assert.match(ui.html,/尚未同步/)
   ui.confirm()
   assert.match(ui.filename,/应急备份/)
   await control.show()
   assert.match(ui.html,/尚未同步.*金额可能不完整/)
   ui.respond=()=>({revision:2})
   await control.flush()
  }
  assert.equal(control.dirty,false)
  assert.equal(Book.read(await copy()).trips[0].paid,680)
 }
})

test('核对时关闭、切到编辑、隐藏页面或连续点击都不会迟到下载、抢回弹窗或覆盖本页',async()=>{
 for(const action of ['close','edit','hidden','switch','expired','other','repeat']){
  const {ui,state,control}=client()
  const job=Promise.withResolvers()
  ui.respond=()=>job.promise
  const done=control.export()
  assert.ok(control.checkingLedger())
  await control.show()
  await control.export()
  await control.checkRevision()
  assert.deepEqual(ui.requests,['session'])
  if(action==='close')state.sheet.close()
  if(action==='edit')state.modal('编辑行程','<form>草稿</form>')
  if(action==='hidden')state.document.hidden=true
  if(action==='switch')control.switched()
  if(action==='expired')ui.server.account=null
  if(action==='other')ui.server.account='另一人'
  job.resolve(ui.server)
  await done
  assert.equal(ui.copies.length,action==='repeat'?1:0,action)
  assert.equal(control.version,action==='repeat'?2:1)
  assert.equal(control.checkingLedger(),false)
  if(action==='edit')assert.equal(ui.title,'编辑行程')
  if(action==='close')assert.equal(state.sheet.open,false)
  if(action==='hidden')assert.match(ui.html,/暂停/)
  if(['switch','expired','other'].includes(action))assert.match(ui.html,/登录状态已变化/)
 }
})

test('访客不会通过月报载入或导出账号数据',async()=>{
 const {ui,control,state}=client()
 state.signInForHistory=page=>ui.destination=page
 runInNewContext("account=''",state)
 await control.show()
 assert.equal(ui.destination,'bills')
 assert.deepEqual(ui.requests,[])
 assert.equal(ui.copies.length,0)
})
