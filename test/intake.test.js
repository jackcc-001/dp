'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {runInNewContext}=require('node:vm')
const Intake=require('../public/intake')
const Book=require('../public/book')
const Availability=require('../public/availability')
const app=readFileSync(require.resolve('../public/app.js'),'utf8')
const today='2026-12-16'

test('识别明确时段，避开聊天发送时间，跨年给出预约和补录两个日期',()=>{
 for(const sep of ['–','-','—',' ～ ',' 到 ','至']){
  const result=Intake.chat('测试 09:20\n1月2日 10：00'+sep+'16:00，2人',today)
  assert.deepEqual(result,{dates:['2027-01-02','2026-01-02'],times:['10:00–16:00'],people:[2]})
 }
 assert.deepEqual(Intake.chat('2025年1月2日，10:00 碰面，16:00结束，3位',today),{
  dates:['2025-01-02'],times:['10:00–16:00'],people:[3]})
})

test('多时段或多人数组合留给地陪确认，不把无效时间、日期和超限人数填入',()=>{
 assert.deepEqual(Intake.chat('12/21 9:20-12:30，2位，或者 14:00–17:00 3人',today),{
  dates:['2026-12-21'],times:['09:20–12:30','14:00–17:00'],people:[2,3]})
 assert.deepEqual(Intake.chat('2027/02/29 17:00-12:00 101人',today),{dates:[],times:[],people:[]})
 assert.deepEqual(Intake.chat('客人 09:20\n10:00 和 16:00',today).times,['10:00–16:00'])
 assert.deepEqual(Intake.chat('10:00\n16:00',today).times,['10:00–16:00'])
 assert.deepEqual(Intake.chat('12月20日 10:00\n结束 16:00',today).times,['10:00–16:00'])
 assert.deepEqual(Intake.chat('12月20日 10:00',today).times,['10:00'])
 assert.deepEqual(Intake.chat('10:00-16:00',today).dates,[])
 assert.deepEqual(Intake.chat('9:50 碰面',today).times,['09:50'])
 assert.deepEqual(Intake.chat('2月29日','2027-12-16').dates,['2028-02-29'])
})

const slot=(start,end,id='walk')=>({date:today,region:Book.japan,start,end,id})
test('通勤提示计入已约延长，调整时保留原时长，例外不改变设置或行程',()=>{
 const previous={...slot(600,750),extras:[{minutes:30,money:300}]}
 const current=slot(790,970,'new')
 const entries=[previous,current,{...slot(970,1020,'old'),cancelled:true}]
 const warning=Intake.commute(entries,current,30,'new')
 assert.match(warning.message,/10 分钟/)
 assert.deepEqual(warning.suggested,{start:810,end:990})
 assert.equal(current.start,790)
 assert.equal(Intake.commute(entries,{...current,...warning.suggested},30,'new'),null)
 assert.equal(Intake.commute(entries,current,0,'new'),null)
 assert.equal(Intake.commute(entries,current,30,'new',true),null)
})

test('预留不足可双向提醒，私人安排已有提前量不被占用，延长只提示下段',()=>{
 const next={...slot(1030,1120,'other'),buffer:45}
 const current=slot(790,970,'new')
 const entries=[slot(600,780),next]
 const warning=Intake.commute(entries,current,30)
 assert.match(warning.message,/10 分钟.+15 分钟/)
 assert.equal(warning.suggested,undefined)
 assert.deepEqual(Intake.commute([next],current,30).suggested,{start:775,end:955})
 const extension=Intake.commute(entries,current,30,'new',true)
 assert.doesNotMatch(extension.message,/上一段/)
 assert.match(extension.message,/15 分钟/)
 assert.equal(extension.suggested,undefined)
})

test('通勤按实时时差计算，不建议把行程挪到次日',()=>{
 const travel={...slot(600,720),region:Book.china} // 东京时间 11–13 时
 assert.equal(Intake.commute([travel],slot(785,965),30).suggested.start,810)
 const late=slot(1250,1439)
 const morning={...slot(0,300),date:'2026-12-17'}
 assert.match(Intake.commute([morning],late,30).message,/1 分钟/)
 assert.equal(Intake.commute([slot(1080,1250)],late,30).suggested,undefined)
})

test('从回复建单只带入勾选的常用报价、所选日期和时间，不写入手帖或推算实收',()=>{
 const db=Book.blank({...Book.japan,currency:'CNY'})
 for(const billing of ['hourly','fixed']){
  const hourly=billing==='hourly'
  Object.assign(db.defaults,{billing,hourlyRate:hourly?100:null,price:hourly?null:500,deposit:50})
  const selected={date:'2027-01-03',start:645,end:945}
  const draft=Intake.booking(db,{...selected,deposit:50,paid:100},true)
  assert.deepEqual(draft,{...Book.tripDraft(db),...selected})
  draft.region.currency='JPY'
  assert.equal(db.region.currency,'CNY')
  assert.deepEqual(Intake.booking(db,selected,false),{...Book.tripDraft(db),...selected,price:null,hourlyRate:null})
  assert.equal(db.trips.length,0)
 }
})

test('回复预览多时段须选一段，带入前复核冲突，单段可直接核对编辑',()=>{
 const db=Book.blank(),nodes={},feedback={}
 db.defaults.hourlyRate=3500
 const slots=[{date:'2099-02-01',start:600,end:780},{date:'2099-02-03',start:780,end:1000}]
 let opened
 const reply=runInNewContext(app.slice(app.indexOf('const availabilityWindows='),app.indexOf('function poster(data)'))+'\n;availabilityReply',{
  db,Intake,Availability,time:String,dayLabel:String,btn:()=>'',icon:()=>'',modal(){},selectField:()=>'',escapeText:String,
  get:key=>nodes[key]??={},sheet:{querySelector:()=>feedback},
  tripEditor:(t,source,place,booking)=>{opened=booking},availabilityEntries:()=>db.blocks
 })
 reply({slots,rate:true},'每小时 3500 日元')
 const pick=nodes['[name=confirmedSlot]'],start=nodes['#bookSlot']
 assert.equal(start.disabled,true)
 pick.value='1'
 pick.onchange()
 assert.equal(start.disabled,false)
 db.blocks.push({...slots[1],region:db.region})
 start.onclick()
 assert.match(feedback.textContent,/冲突/)
 assert.equal(opened,undefined)
 db.blocks.pop()
 start.onclick()
 assert.deepEqual(opened,{...Book.tripDraft(db),...slots[1]})
 reply({slots:[slots[0]],rate:false},'')
 nodes['#bookSlot'].onclick()
 assert.deepEqual(opened,{...Book.tripDraft(db),...slots[0],hourlyRate:null})
 assert.equal(db.trips.length,0)
})

const browserCode=app.split("document.addEventListener('click',event=>")[0]
test('通勤例外只对已核对的时间有效，不能越过实际冲突',()=>{
 const db=Book.blank(),date='2099-02-02'
 db.defaults.buffer=30
 db.blocks=[{...slot(600,780,'private'),date,title:'私人安排'}]
 let notice,choice,adjust
 const error={insertAdjacentHTML(){
  choice={checked:false}
  adjust={}
  notice={dataset:{},remove(){notice=null},scrollIntoView(){},querySelector:key=>key==='button'?adjust:choice}
 }}
 let summary
 const fields={start:{scrollIntoView(){},dispatchEvent(){summary=ui.tripInputSummary(fields)}},end:{},chat:{},date:{value:date},people:{value:2}}
 const form={querySelector:key=>key==='#commute'?notice:error,elements:fields}
 const sheet={querySelector:()=>form}
 const ui=runInNewContext(browserCode+'\n;({checkHours,checkCommute,tripInputSummary})',{
  Book,db,Intake,Event,account:'test',document:{querySelector:key=>key==='#sheet'?sheet:notice}
 })
 const proposed={...slot(790,970),date}
 assert.equal(ui.checkCommute(proposed),false)
 choice.checked=true
 assert.equal(ui.checkCommute(proposed),true)
 assert.equal(ui.checkCommute({...proposed,start:800}),false)
 adjust.onclick()
 assert.equal(form.elements.start.value,'13:30')
 assert.equal(form.elements.end.value,'16:20')
 assert.match(summary,/13:30–16:20 · 2 人/)
 assert.match(ui.checkHours(date,765,965),/私人安排/)
 assert.equal(ui.checkHours(date,790,970),undefined)
})

test('从日历回复时显示当天全部空档，约满改为下个可约日，不预填冲突时段',()=>{
 const db=Book.blank(),date='2099-02-02'
 db.blocks=[{...slot(780,840),date}]
 const choices={querySelectorAll:()=>[]},focus={}
 const form={classList:{add(){}},querySelectorAll:()=>[],querySelector:key=>key==='[data-period=day]'?focus:{}}
 const nodes={'#sheet':{querySelector:()=>form},'#slotChoices':choices}
 const show=runInNewContext(browserCode+"\n;form=()=>{};page='plan';day=date;()=>availability(null,'reply')",{
  Book,db,Availability,date,recordUse(){},document:{querySelector:key=>nodes[key]??={}}
 })
 show()
 assert.match(choices.innerHTML,/10:00 – 13:00[\s\S]*14:00 – 18:00/)
 db.blocks=[{...slot(600,1080),date}]
 show()
 assert.match(choices.innerHTML,/当天没有符合[\s\S]*看下一个可约日/)
 assert.doesNotMatch(choices.innerHTML,/10:00 – 18:00/)
 nodes['#nextOpen'].onclick()
 assert.match(choices.innerHTML,/2月3日[\s\S]*10:00 – 18:00/)
})

function minimumEditor(){
 const organizer=readFileSync(require.resolve('../public/organizer.js'),'utf8')
 let fields,submit,closed
 const hint={},minimum={value:'120',validity:{valid:true},get valueAsNumber(){return Number(this.value)}}
 const node={elements:{include:{},minMinutes:minimum},classList:{add(){}},
  querySelector:key=>key==='#minimumHint'?hint:{},querySelectorAll:()=>[]}
 const nodes={'#sheet':{querySelector:()=>node,addEventListener:(event,fn)=>{closed=fn}},
  '#slotChoices':{querySelectorAll:()=>[]}}
 const state={
  Book,Availability,CardOptions:require('../public/card-options'),db:Book.blank(),account:'测试',recordUse(){},
  document:{querySelector:key=>nodes[key]??={}},FormData:class{constructor(){return []}},
  capture:(name,body,label,save)=>{fields=body;submit=save}
 }
 const open=runInNewContext(organizer+'\n'+browserCode+`
  form=capture
  wireServices=wirePricing=wireRegion=changed=()=>{}
  wireProfile=()=>()=>''
  page='plan';day='2099-02-02'
  ;action`,state)
 function checkPicker(duration,profile=false){
  if(!profile)assert.ok(fields.includes('至少 '+duration))
  assert.ok(fields.includes('注明 '+duration+'起约'))
 }
 function checkSettings(minutes,duration){
  assert.equal(fields.match(/name="minMinutes"[^>]*value="(\d+)"/)?.[1],String(minutes))
  assert.match(fields,/name="minMinutes"[^>]*autocomplete="off"[^>]*aria-describedby="minimumHint"/)
  assert.equal(minimum.value,String(minutes))
  assert.equal(hint.textContent,duration+'起约 · 可约卡和档期回复共用')
 }
 return {state,nodes,open,checkPicker,checkSettings,minimum,hint,
  fields:()=>fields,submit:data=>submit(data),closed:()=>closed()}
}

test('档期里的制卡、回复和两处常用设置共用起约时长，保存后返回或重开都一致',async()=>{
 const {state,nodes,open,checkPicker,checkSettings,submit,closed}=minimumEditor()
 async function checkBoth(minutes,duration){
  for(const route of ['available','replyStart']){
   await open(route)
   checkPicker(duration)
   nodes['#slotPrefs'].onclick()
   checkSettings(minutes,duration)
   closed()
   checkPicker(duration)
  }
 }
 await checkBoth(180,'3 小时')
 state.db=Book.read({...state.db,defaults:{...state.db.defaults,minMinutes:120}})
 await checkBoth(120,'2 小时')
 // 从旧手帖的回复页修改一次，卡片和回复都应读到保存后的分钟数。
 nodes['#slotEditHours'].onclick()
 assert.equal(submit({...state.db.region,billing:'hourly',hourlyRate:'',depositPlan:'returned',
  start:'10:00',end:'18:00',minMinutes:'180',buffer:'0'}),undefined)
 closed()
 checkPicker('3 小时')
 state.db=Book.read(JSON.parse(JSON.stringify(state.db)))
 await checkBoth(180,'3 小时')
})

test('从制卡和我的信息点修改常用报价，实时核对起约时间，旧手帖只在本人保存后改变',async()=>{
 const {state,nodes,open,fields,checkPicker,checkSettings,minimum,hint,submit,closed}=minimumEditor()
 Object.assign(state.db.defaults,{hourlyRate:3000,minMinutes:120})
 await open('available')
 checkPicker('2 小时')
 assert.match(fields(),/修改常用报价/)
 nodes['#offerPrefs'].onclick()
 checkSettings(120,'2 小时')
 minimum.value='95'
 minimum.oninput()
 assert.equal(minimum.value,'95')
 assert.equal(hint.textContent,'1 小时 35 分钟起约 · 可约卡和档期回复共用')
 minimum.value=''
 minimum.validity.valid=false
 minimum.oninput()
 assert.doesNotMatch(hint.textContent,/起约|NaN/)
 assert.equal(state.db.defaults.minMinutes,120)
 closed()
 checkPicker('2 小时')
 minimum.validity.valid=true
 nodes['#offerPrefs'].onclick()
 checkSettings(120,'2 小时')
 minimum.value='180'
 minimum.oninput()
 assert.equal(state.db.defaults.minMinutes,120)
 assert.equal(submit({...state.db.region,billing:'hourly',hourlyRate:'3000',depositPlan:'returned',
  start:'10:00',end:'18:00',minMinutes:minimum.value,buffer:'0'}),undefined)
 closed()
 checkPicker('3 小时')
 state.db=Book.read(JSON.parse(JSON.stringify(state.db)))
 assert.equal(state.db.defaults.hourlyRate,3000)
 for(const route of ['profile','available','replyStart']){
  await open(route)
  checkPicker('3 小时',route==='profile')
  // 模拟浏览器保留着上次的 120。每个入口只在打开时从当前手帖取值。
  minimum.value='120'
  nodes[route==='replyStart'?'#slotPrefs':'#offerPrefs'].onclick()
  checkSettings(180,'3 小时')
  closed()
  checkPicker('3 小时',route==='profile')
 }
})

test('手选短时段时不能同时声明更长的起约时间，取消本次声明后可以继续',()=>{
 const db=Book.blank(),slot={date:'2099-02-02',start:600,end:720}
 const values={'[name=date]':slot.date,'[name=start]':'10:00','[name=end]':'12:00'}
 const row={querySelector:key=>({value:values[key]})}
 const choices={querySelectorAll:key=>key==='.manual-slot'?[row]:[],querySelector:()=>null}
 const form={classList:{add(){}},querySelectorAll:()=>[],querySelector:()=>({})}
 const nodes={'#sheet':{querySelector:()=>form},'#slotChoices':choices}
 const ui=runInNewContext(browserCode+`
  let submit,reply
  form=(title,body,label,fn)=>{submit=fn}
  availabilityReply=(data,quote)=>{reply={data,quote}}
  availability({period:'custom',slots:[slot]},'reply')
  ;({submit,read:()=>reply})`,{
  Book,db,slot,Availability,document:{querySelector:key=>nodes[key]??={}}
 })
 assert.match(ui.submit({showMinimum:'on'}),/短于起约时长/)
 assert.equal(ui.read(),undefined)
 assert.equal(ui.submit({}),undefined)
 assert.equal(ui.read().quote,'')
 assert.equal(db.defaults.minMinutes,180)
 values['[name=end]']='13:00'
 ui.submit({showMinimum:'on'})
 assert.equal(ui.read().quote,'3 小时起约。')
})
