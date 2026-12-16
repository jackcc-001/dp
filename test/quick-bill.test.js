'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const Book=require('../public/book')
const CardOptions=require('../public/card-options')
const Monthly=require('../public/monthly')
const source=['organizer','quick-bill','app'].map(name=>readFileSync(join(__dirname,'../public',name+'.js'),'utf8')).join('\n')

// 用真实的按钮分发、表单提交回调和账本算法，仅替换弹窗容器及存储。
function screen(props={},currency='CNY'){
 const raw={id:'booking',date:'2026-12-15',title:'测试 <站前>',kind:'陪同',people:1,region:{...Book.japan,currency},
  start:600,end:900,stops:[{title:'站前'}],price:300,expenses:[],extras:[],paid:0,...props}
 const db=Book.read({...Book.blank(),trips:[raw]})
 const input={step:10**-Book.digits(currency),value:''},preview={}
 const resolution=[{},{},{},{}],refundAmount={value:''},confirmDeposit={}
 const sheet={addEventListener(){},querySelector:()=>({elements:{resolution,refundAmount,confirmDeposit},querySelector:()=>resolution[1]})}
 const ui={input,preview,calls:[],t:db.trips[0],resolution,refundAmount,confirmDeposit,cancelPreview:{}}
 const nodes={'[name=paid]':input,'#receivedPreview':preview,'#sheet':sheet,'#cancelPreview':ui.cancelPreview,
  '#cancelCheck':{},'#refundPart':{},'#cancelAgreement':{}}
 const document={querySelector:key=>nodes[key],addEventListener(){}}
 return runInNewContext(source+`
  changed=(message,top,...features)=>{ui.calls.push(features.join(','))}
  modal=(title,html)=>{Object.assign(ui,{title,html})}
  form=(title,html,label,submit,alt)=>{
   Object.assign(ui,{title,html,label,submit,alt})
   ui.resolution.value=/value="later"[^>]*checked/.test(html)?'later':''
  }
  Object.assign(ui,{action,db,conflict,cancelledView,bill:()=>bill(trip()),statement:()=>asText(trip(),'statement')})
 `,{Book,CardOptions,db,ui,account:'testing',document,hosted:false,setInterval(){},HomeScreen:{renderBanner(){}},boot:async()=>{}})
}

test('时长待确认时也能分别记垫付和自费，客人账单不带个人支出',async()=>{
 const ui=screen({...Book.pricing('hourly','CNY',100)})
 assert.match(ui.bill(),/记一笔/)
 await ui.action('quickBill')
 assert.match(ui.html,/客人报销[\s\S]*自己花[\s\S]*收到款项/)
 assert.match(ui.html,/测试 &lt;站前&gt;/)
 await ui.action('own')
 assert.equal(ui.submit({label:'自己车费',money:'20'}),undefined)
 await ui.action('expense')
 assert.ok(ui.submit({label:'门票',money:'40.001'}))
 ui.submit({label:'门票',money:'40'})
 assert.deepEqual(ui.calls,['bill','bill'])
 assert.deepEqual(Book.totals(ui.t),{fee:null,credit:0,pending:0,due:null,advanced:40})
 Object.assign(ui.t,Book.pricing('hourly','CNY',100,180))
 assert.equal(Book.totals(ui.t).due,340)
 assert.match(ui.statement(),/门票 40 元人民币/)
 assert.doesNotMatch(ui.statement(),/自己车费/)
 assert.match(ui.bill(),/自己车费/)
})

test('普通收款在原累计上加本次金额，只记一次，定金和旧单保持原义',async()=>{
 const ui=screen({paid:0.1,deposit:{amount:100,plan:'applied',log:[]}})
 Book.settle(ui.t,'applied',50)
 const deposit=structuredClone(ui.t.deposit)
 await ui.action('receive')
 assert.match(ui.html,/本次收到/)
 assert.match(ui.alt,/改累计额/)
 ui.input.value='0.2'
 ui.input.oninput()
 assert.match(ui.preview.textContent,/保存后累计 0.3 元人民币/)
 assert.equal(ui.t.paid,0.1)
 ui.submit({paid:'0.2'})
 assert.equal(ui.t.paid,0.3)
 assert.match(ui.submit({paid:'0.2'}),/重新打开/)
 assert.equal(ui.calls.length,1)
 const reopened=Book.read({...Book.blank(),trips:[structuredClone(ui.t)]}).trips[0]
 assert.equal(reopened.paid,0.3)
 assert.deepEqual(reopened.deposit,deposit)
 assert.equal(Book.totals(reopened).due,249.7)
 await ui.action('paid')
 assert.match(ui.html,/覆盖原累计额/)
 ui.submit({paid:'0'})
 assert.equal(ui.t.paid,0)
 assert.deepEqual(ui.t.deposit,deposit)
})

test('收款拒绝非正金额、多余小数和超限累计，按本单币种显示多收',async()=>{
 const ui=screen({paid:250},'JPY')
 await ui.action('receive')
 for(const paid of ['','-100','0','NaN','0.1','9999750'])assert.ok(ui.submit({paid}),paid)
 assert.equal(ui.calls.length,0)
 assert.equal(ui.t.paid,250)
 ui.input.value='100'
 ui.input.oninput()
 assert.match(ui.preview.textContent,/累计 350 日元，多收 50 日元/)
 ui.submit({paid:'100'})
 assert.equal(Book.totals(ui.t).due,-50)
})

test('分别前同屏核对未定时长、待处理定金、实收和垫付，结束不改账',async()=>{
 const ui=screen({...Book.pricing('hourly','CNY',100),paid:55,deposit:{amount:100,plan:'applied',log:[]},
  expenses:[{label:'门票',money:40,own:false},{label:'私人花费',money:20,own:true}]})
 const before=structuredClone(ui.t)
 await ui.action('finish',before.id)
 assert.match(ui.html,/计费时长<\/dt><dd>待确认/)
 assert.match(ui.html,/代客垫付<\/dt><dd>40 元人民币/)
 assert.match(ui.html,/已收款（不含定金）<\/dt><dd>55 元人民币/)
 assert.match(ui.html,/定金待处理<\/dt><dd>100 元人民币/)
 assert.match(ui.html,/确认服务费后计算/)
 assert.match(ui.html,/核对账单/)
 assert.match(ui.html,/data-do="finishNow" data-trip-id="booking">已道别，收好行程/)
 assert.doesNotMatch(ui.html,/5 小时|500 元|待收|待退|私人花费|20 元人民币/)
 assert.deepEqual(ui.t,before)
 await ui.action('finishNow',before.id)
 assert.deepEqual(ui.t,{...before,done:true})
 assert.deepEqual(ui.calls,['trip'])
 assert.equal(ui.conflict(before.date,before.start,before.end),ui.t)
 assert.equal(Monthly.summarize(ui.db.trips,before.date.slice(0,7)).count,1)
})

test('从分别前可先取消再处理定金，释放档期后仍能从待处理账单补记，只分配剩余金额',async()=>{
 const ui=screen({deposit:{amount:100,plan:'returned',log:[]}})
 Book.settle(ui.t,'returned',40)
 const before=structuredClone(ui.t)
 await ui.action('finish',before.id)
 assert.match(ui.html,/data-do="cancelTrip" data-trip-id="booking">[^<]*取消行程/)
 assert.doesNotMatch(ui.html,/data-do="deleteMistake"/)
 await ui.action('cancelTrip',before.id)
 assert.match(ui.html,/待处理定金 60 元人民币/)
 assert.match(ui.html,/已退 40 元人民币/)
 assert.match(ui.html,/value="later"[^>]*checked/)
 assert.match(ui.cancelPreview.textContent,/先释放档期/)
 assert.doesNotMatch(ui.html,/删除误录/)
 assert.deepEqual(ui.t,before)
 assert.deepEqual(ui.calls,[])
 ui.submit({resolution:'later'})
 assert.equal(ui.conflict(before.date,before.start,before.end),undefined)
 assert.deepEqual(ui.t,{...before,done:true,cancelled:true,cancelDeposit:{pending:true}})
 assert.deepEqual(Book.list(ui.db.trips,{mode:'due'}),[ui.t])
 assert.deepEqual(Book.list(ui.db.trips,{mode:'upcoming'}),[])
 assert.match(ui.cancelledView(ui.t),/处理定金/)
 assert.equal(Monthly.summarize(ui.db.trips,'2026-12').count,0)
 await ui.action('cancelDeposit:'+before.id)
 assert.doesNotMatch(ui.html,/value="later"/)
 ui.resolution.value='partial'
 ui.resolution[1].onchange()
 ui.confirmDeposit.checked=true
 ui.refundAmount.value='10.07'
 ui.refundAmount.oninput()
 assert.equal(ui.confirmDeposit.checked,false)
 assert.match(ui.cancelPreview.textContent,/退还 10.07 元人民币 · 保留 49.93 元人民币/)
 const choice={resolution:'partial',refundAmount:'10.07'}
 assert.match(ui.submit(choice),/核对/)
 assert.equal(ui.t.cancelDeposit.pending,true)
 ui.submit({...choice,confirmDeposit:'on'})
 const final=structuredClone(ui.t)
 assert.match(ui.submit({...choice,confirmDeposit:'on'}),/记录已变化/)
 assert.deepEqual(ui.t,final)
 assert.deepEqual(ui.calls,['trip','bill'])
 const saved=Book.read(structuredClone(ui.db)).trips[0]
 assert.deepEqual(saved.deposit,before.deposit)
 assert.deepEqual(Book.list([saved],{mode:'due'}),[])
 assert.equal(Book.totals(saved).pending,0)
 assert.equal(saved.cancelDeposit.returned,10.07)
 assert.equal(saved.cancelDeposit.retained,49.93)
 assert.equal(Monthly.summarize([saved],'2026-12').currencies[0].net,49.93)
 assert.doesNotMatch(ui.cancelledView(saved),/data-do="cancelDeposit:/)
})

test('取消时可全退、部分退或全部保留，确认前金额不变，重新打开只计一次',async()=>{
 for(const [resolution,returned,retained] of [['refund',100,0],['partial',40,60],['retain',0,100]]){
  const ui=screen({...Book.pricing('hourly','CNY',130),deposit:{amount:100,plan:'applied',log:[]}})
  const before=structuredClone(ui.t)
  await ui.action('cancelTrip:edit',before.id)
  assert.doesNotMatch(ui.html,/删除误录/)
  assert.match(ui.submit({resolution:'partial',refundAmount:'140',confirmDeposit:'on'}),/部分退还/)
  assert.match(ui.submit({resolution,refundAmount:'40'}),/核对/)
  assert.deepEqual(ui.t,before)
  ui.submit({resolution,refundAmount:'40',confirmDeposit:'on'})
  const saved=Book.read(structuredClone(ui.db)).trips[0]
  assert.deepEqual(saved,{...before,cancelled:true,done:true,cancelDeposit:{returned,retained,at:saved.cancelDeposit.at}})
  const month=Monthly.summarize([saved],'2026-12')
  assert.equal(month.count,0)
  assert.equal(month.currencies[0]?.net||0,retained)
  assert.equal(month.currencies[0]?.fee||0,0)
  assert.equal(ui.conflict(before.date,before.start,before.end),undefined)
 }
})

test('分别前转取消需先核对收款或垫付，确认后释放档期，重开保留原账和路线且不计月报',async()=>{
 for(const paid of [0,55]){
  const expenses=[{label:'车费',money:20,own:true}]
  if(!paid)expenses.push({label:'门票',money:40,own:false})
  const ui=screen({paid,stops:[{title:'站前',text:'北口'},{title:'花园',done:true}],
   deposit:{amount:100,plan:'returned',log:[]},extras:[{minutes:30,money:60}],expenses})
  Book.settle(ui.t,'returned',100)
  const before=structuredClone(ui.t)
  await ui.action('finish',before.id)
  assert.match(ui.html,/data-do="cancelTrip" data-trip-id="booking"/)
  await ui.action('cancelTrip',before.id)
  assert.equal(ui.label,'取消并保留账目')
  assert.doesNotMatch(ui.html,/deleteMistake|删除误录/)
  assert.match(ui.html,paid?/普通收款 55 元人民币/:/垫付 40 元人民币/)
  assert.match(ui.html,/<input type="checkbox" required>已核对以上款项/)
  assert.deepEqual(ui.t,before)
  assert.deepEqual(ui.calls,[])
  assert.equal(ui.conflict(before.date,before.start,before.end),ui.t)
  ui.submit()
  assert.deepEqual(ui.calls,['trip'])
  assert.equal(ui.conflict(before.date,before.start,before.end),undefined)
  const saved=Book.read(structuredClone(ui.db))
  assert.deepEqual(saved.trips,[{...before,done:true,cancelled:true}])
  const report=Monthly.summarize(saved.trips,before.date.slice(0,7))
  assert.equal(report.count,0)
  assert.deepEqual(report.currencies,[])
  assert.equal(report.cancelled[0].id,before.id)
 }
})

test('误录删除只在编辑行程进入的取消页保留，两个入口都需确认且不自动改账',async()=>{
 const ui=screen({paid:55})
 const before=structuredClone(ui.t)
 await ui.action('cancelTrip:edit',before.id)
 assert.match(ui.html,/data-do="deleteMistake"/)
 assert.match(ui.html,/已核对以上款项/)
 assert.equal(ui.label,'取消并保留账目')
 await ui.action('cancelTrip',before.id)
 assert.doesNotMatch(ui.html,/data-do="deleteMistake"/)
 assert.match(ui.html,/已核对以上款项/)
 assert.equal(ui.label,'取消并保留账目')
 assert.deepEqual(ui.t,before)
 assert.deepEqual(ui.calls,[])
})

test('道别按实际计费分钟及已抵金额计算尾款，未处理定金不预扣',async()=>{
 const ui=screen({...Book.pricing('hourly','CNY',100,180),deposit:{amount:100,plan:'applied',log:[]},
  expenses:[{label:'门票',money:40,own:false},{label:'车费',money:20,own:true}]})
 await ui.action('finish')
 assert.match(ui.html,/处理定金前待收<\/dt><dd>340 元人民币/)
 assert.match(ui.html,/定金约好抵扣服务费/)
 assert.match(ui.html,/计费时长<\/dt><dd>3 小时/)
 Book.settle(ui.t,'applied',100)
 await ui.action('finish')
 assert.match(ui.html,/定金已抵扣<\/dt><dd>100 元人民币/)
 assert.match(ui.html,/待收<\/dt><dd>240 元人民币/)
 assert.doesNotMatch(ui.html,/定金待处理/)
})

test('旧一口价含延长只算一次，退还定金独立列出，明确零时长可结清',async()=>{
 const ui=screen({extras:[{minutes:30,money:60}],paid:400,deposit:{amount:100,plan:'returned',log:[]}})
 Book.settle(ui.t,'returned',100)
 await ui.action('finish')
 assert.match(ui.html,/服务费（含延长）<\/dt><dd>360 元人民币/)
 assert.match(ui.html,/定金已退还<\/dt><dd>100 元人民币/)
 assert.match(ui.html,/待退<\/dt><dd>40 元人民币/)
 assert.doesNotMatch(ui.html,/计费时长/)
 const zero=screen(Book.pricing('hourly','CNY',100,0))
 await zero.action('finish')
 assert.match(zero.html,/计费时长<\/dt><dd>0 分钟/)
 assert.match(zero.html,/已结清/)
})
