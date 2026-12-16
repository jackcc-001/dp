'use strict'

const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const Book=require('../public/book')
const [accountSource,monthlySource,viewSource]=['account','monthly','update-view'].map(name=>
 readFileSync(join(__dirname,'../public/'+name+'.js'),'utf8'))
const before='a'.repeat(20),after='b'.repeat(20),today='2026-12-16'
const person='核对账号甲'
function storage(){
 const values=new Map()
 return {values,getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),
  removeItem:key=>values.delete(key)}
}
function entry(id,more={}){
 return {id,date:'2026-11-03',done:true,title:'不会写入位置的行程',start:600,end:780,
  kind:'陪同',people:1,price:235,paid:235,stops:[{title:'不会写入位置的地点'}],expenses:[],extras:[],...more}
}

// 每次启动都创建新窗口和手帖。模拟桌面进程回收时，只保留 localStorage。
async function start({build=before,account=person,target='',desktop='ios',local=storage(),tab=storage(),missing=false,
 trips=[entry('first'),entry('second')]}={}){
 const nodes={},requests=[],book=Book.read({...Book.blank(),trips})
 const sheet={open:false,scrollTop:0,close(){this.open=false},replaceChildren(){},querySelector:key=>nodes[key]}
 const state={
  Book,TextEncoder,crypto,URL,localStorage:local,navigator:{standalone:desktop==='ios'},
  location:{href:'https://example.org/'+(target?'?wbBuild='+target:'')},
  document:{documentElement:{dataset:{build,server:'1'}},addEventListener(){}},
  window:{localStorage:local,sessionStorage:tab,matchMedia:()=>({matches:desktop==='android'}),
   scrollY:0,scrollTo(_x,y){this.scrollY=y},addEventListener(){}},
  session:{account,book,revision:8,complete:!!account},requests,
  page:'',day:'',filters:{},sheet,feedbackDraft:{},initial:Book.blank,
  today:()=>today,startPage:()=>trips.length?'walk':'welcome',isDemo:id=>id==='sample',
  archiveState:()=>({bills:{mode:'all',month:'',query:''},trips:{mode:'all',month:'',query:''}}),
  render(){state.rendered=state.page},get:key=>nodes[key],
  modal(title,html){
   sheet.open=true
   state.dialog=title
   for(const key of Object.keys(nodes))delete nodes[key]
   for(const [,id] of html.matchAll(/ id="(\w+)"/g))nodes['#'+id]={}
   if(nodes['#monthlyBody'])nodes['#monthlyCard']={}
   if(nodes['#monthlyBack']){
    nodes['#monthlyBack'].dataset={month:html.match(/data-month="([^"]+)"/)[1]}
    nodes['#monthlyImage'].getContext=()=>({})
   }
  },
  Image:class {},icon:()=>'',unit:()=>'',dayLabel:String,escapeText:String,pictureControls:()=>''
 }
 const source=[accountSource,monthlySource,missing?'':viewSource].join('\n')
 const app=runInNewContext(source+`
  api=async(path,values)=>{requests.push([path,values]);return session}
  function trip(){return db.trips.find(row=>row.id===db.id)}
  ;({boot,view:typeof UpdateView!=='undefined'&&UpdateView,monthly:Monthly,get db(){return db}})`,state)
 await app.boot()
 assert.equal(requests[0][0],'session')
 assert.ok(state.rendered,'启动时已渲染手帖')
 return {...app,state,local,tab,nodes,requests}
}

test('同一标签更新一次性还原筛选、搜索和滚动位置，不覆盖新会话中的手帖',async()=>{
 const {state,view,tab}=await start({desktop:false})
 state.page='bills'
 state.window.scrollY=524
 state.filters.bills={mode:'due',month:'2026-11',query:'搜索文字'}
 state.filters.trips={mode:'past',month:'2026-10',query:'另一组筛选'}
 assert.equal(view.remember(after),true)
 const options={desktop:false,tab,build:after,target:after,trips:[entry('new')]}
 const fresh=await start(options)
 assert.equal(fresh.state.rendered,'bills')
 assert.deepEqual(fresh.state.filters,state.filters)
 assert.equal(fresh.state.window.scrollY,524)
 assert.equal(fresh.db.trips[0].id,'new')
 assert.equal(tab.values.size,0)
 assert.equal((await start(options)).state.page,'walk')
})

test('独立桌面被回收后仅跨构建恢复一次，长期位置不含账号、搜索词和行程内容',async()=>{
 for(const desktop of ['ios','android']){
  const {state,view,local}=await start({desktop})
  state.page='plan'
  state.day='2028-02-29'
  state.filters.bills={mode:'paid',month:'2026-11',query:'隐私搜索词'}
  state.window.scrollY=300
  view.background(true)
  assert.doesNotMatch([...local.values.values()].join(''),/核对账号甲|隐私搜索词|不会写入位置/)
  const [key,raw]=[...local.values][0]
  const saved=JSON.parse(raw)
  saved.bills.query='遗留的搜索词'
  local.setItem(key,JSON.stringify(saved))
  const options={desktop,local,build:after}
  const fresh=await start(options)
  assert.equal(fresh.state.rendered,'plan')
  assert.equal(fresh.state.day,'2028-02-29')
  assert.equal(fresh.state.window.scrollY,300)
  assert.deepEqual(fresh.state.filters.bills,{mode:'paid',month:'2026-11',query:''})
  assert.equal((await start(options)).state.page,'walk')
 }
})

test('同构建、普通浏览器、后台有草稿、切换账号和登录过期均不恢复桌面位置',async()=>{
 for(const options of [{build:before},{desktop:false},{unsafe:true},{account:'核对账号乙'},{account:''}]){
  const {state,view,local}=await start()
  state.page='plan'
  state.day='2027-04-15'
  view.background(true)
  if(options.unsafe)view.background(false)
  const fresh=await start({local,build:after,...options})
  assert.notEqual(fresh.state.page,'plan')
  assert.equal(fresh.state.day,today)
  if(options.desktop!==false)assert.equal((await start({local,build:after})).state.page,'walk')
 }
})

test('换号、登出或更新目标不匹配时清除同一标签的位置，不串用搜索词',async()=>{
 for(const options of [{account:'核对账号乙'},{account:''},{target:before},{target:''},{target:'bad'}]){
  const {state,view,tab}=await start()
  state.page='trips'
  state.filters.trips.query='不应被看到的词'
  view.remember(options.target==='bad'?'bad':after)
  const fresh=await start({tab,build:after,target:after,...options})
  assert.notEqual(fresh.state.page,'trips')
  assert.equal(fresh.state.filters.trips.query,'')
  assert.equal(tab.values.size,0)
 }
})

test('已跳转但缓存仍是旧 HTML 时接续原位置，普通重开不重复消费',async()=>{
 const {state,view,tab}=await start()
 state.page='plan'
 state.day='2027-01-09'
 view.remember(after)
 const cached=await start({tab,build:before,target:after})
 assert.equal(cached.state.rendered,'plan')
 assert.equal(cached.state.day,'2027-01-09')
 assert.equal((await start({tab,build:after})).state.page,'walk')
})

test('损坏的位置、无效日期和月份不进入页面，无法使用存储时仍可打开手帖',async()=>{
 const {state,view}=await start()
 for(const day of ['2027-02-29','2026-13-01','2026-02-30','2026-01-01"','',null,22]){
  view.select({page:'plan',day,y:-30})?.()
  assert.equal(state.day,today)
  assert.equal(state.window.scrollY,0)
 }
 view.select({page:'bills',bills:{month:'2026-13',mode:'upcoming'},report:'2026-00'})?.()
 assert.equal(state.filters.bills.month,'')
 assert.equal(state.filters.bills.mode,'all')
 assert.equal(state.sheet.open,false)
 const broken=storage()
 broken.setItem('walkbook-update-view','{')
 assert.equal((await start({local:broken,build:after})).state.page,'walk')
 const blocked={getItem(){throw Error()},setItem(){throw Error()},removeItem(){throw Error()}}
 const fresh=await start({local:blocked,tab:blocked})
 assert.equal(fresh.view.remember(after),false)
 assert.doesNotThrow(()=>fresh.view.background(true))
 assert.equal((await start({missing:true})).state.page,'walk')
})

test('账单和行程详情按原编号恢复，已删除回到对应列表，不能打开其他单',async()=>{
 for(const page of ['bill','walk']){
  const old=await start()
  old.state.page=page
  old.db.id='second'
  const options={build:after,target:after,tab:old.tab}
  old.view.remember(after)
  const fresh=await start(options)
  assert.equal(fresh.state.rendered,page)
  assert.equal(fresh.db.id,'second')
  old.view.remember(after)
  const missing=await start({...options,trips:[entry('first')]})
  assert.equal(missing.state.rendered,page==='bill'?'bills':'trips')
 }
})

test('访客不能借恢复位置查看历史、示例、取消单或收入月报',async()=>{
 const app=await start({account:''})
 const future={done:false,date:'2099-12-01'}
 app.db.trips=Book.read({...Book.blank(),trips:[
  entry('done'),entry('cancelled',{cancelled:true}),entry('sample',future),entry('next',future)
 ]}).trips
 for(const id of ['done','cancelled','sample']){
  app.view.select({page:'bill',id,bills:{mode:'past'},trips:{mode:'cancelled'}})?.()
  assert.equal(app.state.page,'bills')
  assert.equal(app.state.filters.bills.mode,'all')
  assert.equal(app.state.filters.trips.mode,'all')
 }
 app.view.select({page:'bills',report:'2026-11',card:true})?.()
 assert.equal(app.state.sheet.open,false)
 app.view.select({page:'bill',id:'next'})?.()
 assert.equal(app.state.page,'bill')
 assert.equal(app.db.id,'next')
})

test('收入月报和小卡按原月份从新数据重算，已全部取消时退回月报，不重复上报使用',async()=>{
 for(const card of [false,true]){
  const {state,view,monthly,tab}=await start()
  state.page='bills'
  monthly.open('2026-11',card)
  state.sheet.scrollTop=84
  view.remember(after)
  const options={tab,build:after,target:after,trips:[entry('new',{price:812,paid:812})]}
  const fresh=await start(options)
  assert.equal(fresh.state.dialog,card?'月度小卡':'收入月报')
  assert.equal(fresh.monthly.activeMonth(),'2026-11')
  assert.equal(fresh.state.sheet.scrollTop,84)
  if(!card)assert.match(fresh.nodes['#monthlyBody'].innerHTML,/812/)
  assert.deepEqual(fresh.requests.map(([,data])=>data?.feature),[undefined,'open'])
  view.remember(after)
  const empty=await start({...options,trips:[entry('new',{cancelled:true})]})
  assert.equal(empty.state.dialog,'收入月报')
  assert.match(empty.nodes['#monthlyBody'].innerHTML,/已取消 · 1 单/)
  assert.equal(empty.monthly.activeMonth(),'2026-11')
 }
})
