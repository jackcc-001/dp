
'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {randomBytes} = require('node:crypto')
const {start} = require('../scripts/dev')
const {init} = require('../scripts/init')
const {createHandler} = require('../lib/service')
const {context, adminReady} = require('../lib/auth')
const Book = require('../public/book')
const Availability = require('../public/availability')
const Monthly = require('../public/monthly')

function randomPassword() {return randomBytes(18).toString('hex')}
test('手机手帖与运营后台联调',async t=>{
  const adminPassword = randomPassword()
  const {origin,close,db,adminPath}=await start({port:0,adminPassword})
  t.after(close)
  const request=(route,...args)=>send('/api/'+route,...args)
  const full=(route,values,cookie,status=200)=>send('/api/'+route,values,cookie,status,origin,true)
  const requestAdmin=(route,...args)=>send('/'+adminPath+'/'+route,...args)
  async function send(path,values,cookie='',status=200,from=origin,archives=false,headers={}) {
    const response=await fetch(origin+path,{
      method:values?'POST':'GET',headers:{'Content-Type':'application/json',Origin:from,Cookie:cookie,
        ...(archives?{'X-Walkbook-Cancellations':'1'}:{}),...headers},
      body:values?JSON.stringify(values):undefined
    })
    const body=await response.json()
    assert.equal(response.status,status,path+' '+(body.error||''))
    assert.match(response.headers.get('cache-control'),/no-store/)
    return {...body,cookie:response.headers.get('set-cookie')?.split(';')[0]}
  }
  const alice={username:'手帖测试甲',password:randomBytes(64).toString('hex')}
  const bob={username:'手帖测试乙',password:randomPassword().slice(0,8)}
  let member,other,admin,book
  await t.test('页面与后台分开，数据源文件不在静态目录中',async()=>{
    const home=await (await fetch(origin)).text()
    assert.match(home,/data-server="1"/)
    assert.ok(!home.includes(adminPath))
    assert.equal((await fetch(origin+'/lib/schema.sql')).status,404)
    assert.equal((await request('session')).account,null)
    await request('feedback',null,'',401)
    await requestAdmin('overview',null,'',401)
    await request('activity',{feature:'open'},'',401)
    await request('register',alice,'',403,'https://other.invalid')
  })
  await t.test('注册和登录都接受 8 到 128 位密码，管理员密码仍至少 24 位',async()=>{
    for (const action of ['register','login']) {
      for (const password of [bob.password.slice(0,7),'a'.repeat(129)]) {
        const result=await request(action,{...bob,password},'',400)
        assert.match(result.error,/8 到 128 位/)
      }
    }
    assert.equal(adminReady(adminPassword.slice(0,23)),false)
    assert.equal(adminReady(adminPassword.slice(0,24)),true)
    const first=await request('register',bob)
    await request('logout',{},first.cookie)
    const again=await request('login',bob)
    assert.equal(again.account,bob.username)
    other=again.cookie
  })
  await t.test('桌面应用从公开首页打开，安装清单、脚本和 PNG 图标正确提供',async()=>{
    const home=await (await fetch(origin)).text()
    assert.match(home,/rel="manifest" href="\/manifest.webmanifest"/)
    assert.match(home,/rel="apple-touch-icon".*href="\/icon-180.png"/)
    assert.equal((await fetch(origin+'/install.js')).status,200)
    const response=await fetch(origin+'/manifest.webmanifest')
    assert.match(response.headers.get('content-type'),/^application\/manifest\+json/)
    const manifest=await response.json()
    assert.equal(manifest.start_url,'/')
    assert.equal(manifest.display,'standalone')
    assert.deepEqual([...new Set(manifest.icons.map(icon=>icon.sizes))],['192x192','512x512'])
    for(const size of [180,192,512]){
      const icon=await fetch(origin+'/icon-'+size+'.png')
      assert.equal(icon.headers.get('content-type'),'image/png')
      const png=Buffer.from(await icon.arrayBuffer())
      assert.equal(png.readUInt32BE(16),size)
      assert.equal(png.readUInt32BE(20),size)
    }
  })
  await t.test('旧入口和旧接口失效，随机入口与两项资源均可打开',async()=>{
    assert.match(adminPath,/^[a-f0-9]{32}$/)
    for(const path of ['/admin','/admin/','/admin/index.html','/admin/admin.css','/admin/admin.js',
      '/dashboard/index.html','/dashboard/panel.js','/.env.local','/'+randomBytes(16).toString('hex')+'/']) {
      const result=await fetch(origin+path,{redirect:'manual'})
      assert.equal(result.status,404)
      assert.equal(result.headers.get('location'),null)
      assert.ok(!(await result.text()).includes(adminPath))
    }
    await request('admin-login',{password:adminPassword},'',404)
    await request('admin-logout',{},'',404)
    await request('admin-update',{},'',404)
    await request('admin-feedback',null,'',404)
    await request('overview',null,'',404)
    await request('handle?action=admin-login',{password:adminPassword},'',404)
    for (const suffix of ['','/','/index.html']) {
      const result=await fetch(origin+'/'+adminPath+suffix)
      assert.equal(result.status,200)
      assert.match(result.headers.get('x-robots-tag'),/noindex/)
      assert.match(result.headers.get('cache-control'),/no-store/)
      assert.equal(result.headers.get('referrer-policy'),'no-referrer')
      const html=await result.text()
      assert.match(html,/管理员登录/)
      for (const ext of ['css','js']) {
        const asset='/'+adminPath+'/panel.'+ext
        assert.ok(html.includes('="'+asset+'?'))
        const resource=await fetch(origin+asset)
        assert.equal(resource.status,200)
        assert.ok(resource.headers.get('content-type').startsWith(ext==='css'?'text/css':'text/javascript'))
        assert.ok((await resource.text()).length>0)
      }
    }
  })
  await t.test('登录、注册、凭据区分、账本归属、并发版本与重复部署',async()=>{
    const first=await request('register',alice)
    member=first.cookie
    book=first.book
    assert.equal(book.region.city,'东京')
    assert.equal(book.defaults.minMinutes,180)
    assert.equal(book.trips.length,0)
    await request('register',alice,'',409)
    await request('login',{...alice,password:bob.password},'',401)
    await requestAdmin('overview',null,member,401)
    await requestAdmin('feedback',null,member,401)
    await requestAdmin('update',{},member,401)
    await requestAdmin('login',{password:alice.password},member,401)
    book.profile.name='绝不进入运营统计的私人手帖'
    book.favorites=[{id:'savedPlace',title:'测试收藏',city:'东京',note:'绝不进入运营统计的收藏备注'}]
    book.defaults.hourlyRate=3000
    book.defaults.minMinutes=120
    book.defaults.deposit=1000
    const change={account:alice.username,revision:0,book}
    await request('book',change,'',401)
    await request('book',change,other,409)
    await request('book',{...change,book:{invalid:true}},member,400)
    await request('book',{...change,book:{...book,defaults:{...book.defaults,currency:'CNY'}}},member,400)
    assert.equal((await request('book',change,member)).revision,1)
    await request('book',change,member,409)
    await init(db)
    const separate=(await request('session',null,other)).book
    assert.equal(separate.profile.name,'')
    assert.deepEqual(separate.favorites,[])
    assert.equal(separate.defaults.hourlyRate,null)
    const restored=(await request('session',null,member)).book
    assert.equal(restored.profile.name,book.profile.name)
    assert.deepEqual(restored.favorites,book.favorites)
    assert.deepEqual(restored.defaults,book.defaults)
  })
  await t.test('字段不完整时不能清空新版收藏和收费设置，即使版本号一致',async()=>{
    for (const missing of ['favorites','defaults']) {
      const legacy={...book}
      delete legacy[missing]
      const result=await request('book',{account:alice.username,revision:1,book:legacy},member,409)
      assert.match(result.error,/先导出本页备份再刷新/)
    }
    const saved=await request('session',null,member)
    assert.equal(saved.revision,1)
    assert.deepEqual(saved.book,book)
  })
  await t.test('V3.3 旧页面修改档期时保留新版设置与收藏，拒绝跨账号、过期版本和有报价时换币',async()=>{
    const {defaults,favorites,...legacy}=structuredClone(book)
    legacy.blocks.push({id:'dayOff',title:'休息',date:'2026-12-22',region:{...legacy.region},start:720,end:900,buffer:30})
    const edit={account:alice.username,revision:1,book:legacy}
    await request('book',edit,other,409)
    assert.equal((await request('book',edit,member)).revision,2)
    await request('book',edit,member,409)
    edit.revision=2
    legacy.region.currency='CNY'
    const conflict=await request('book',edit,member,409)
    assert.match(conflict.error,/币种/)
    const saved=await request('session',null,member)
    assert.equal(saved.revision,2)
    assert.deepEqual(saved.book.blocks,legacy.blocks)
    assert.deepEqual(saved.book.defaults,defaults)
    assert.deepEqual(saved.book.favorites,favorites)
    assert.equal(saved.book.region.currency,'JPY')
  })
  await t.test('账号同步保留日本当地时间、人民币时薪和实际时长，拒绝不一致的总价',async()=>{
    const {book}=await request('session',null,other)
    const trip={id:'hours',region:{...book.region,currency:'CNY'},date:'2026-12-16',title:'测试',kind:'陪同',
      start:780,end:1020,people:1,paid:0,expenses:[],extras:[],stops:[{title:'站前'}],
      billing:'hourly',hourlyRate:100,billedMinutes:null,price:0,pricePending:true}
    book.trips.push(trip)
    const change={account:bob.username,revision:0,book}
    // 尚未使用收藏和常用设置的旧版手帖可以正常保存。
    const legacy={...book}
    delete legacy.favorites
    delete legacy.defaults
    await request('book',{...change,book:legacy},other)
    const initial=(await request('session',null,other)).book.trips[0]
    assert.equal(initial.hourlyRate,100)
    assert.equal(initial.billedMinutes,null)
    assert.equal(initial.region.zone,'Asia/Tokyo')
    assert.equal(initial.region.currency,'CNY')
    change.revision=1
    Object.assign(trip,{billedMinutes:210,pricePending:false,price:400})
    await request('book',change,other,400)
    trip.price=350
    await request('book',change,other)
    const final=(await request('session',null,other)).book.trips[0]
    assert.equal(final.billedMinutes,210)
    assert.equal(final.price,350)
  })
  await t.test('旧页面可连续保存和切换无报价的常用币种，早期页面不能改掉已有时薪',async()=>{
    const {book,revision}=await request('session',null,other)
    const {defaults,favorites,...legacy}=book
    const change={account:bob.username,revision,book:legacy}
    for(const currency of ['CNY','JPY']){
      legacy.region.currency=currency
      change.revision=(await request('book',change,other)).revision
      const saved=await request('session',null,other)
      assert.equal(saved.book.defaults.currency,currency)
      assert.equal(saved.book.trips[0].region.currency,'CNY')
    }
    for(const field of ['billing','hourlyRate','billedMinutes'])delete legacy.trips[0][field]
    assert.match((await request('book',change,other,409)).error,/按小时/)
    const saved=await request('session',null,other)
    assert.equal(saved.revision,change.revision)
    assert.equal(saved.book.trips[0].billedMinutes,210)
    assert.equal(saved.book.trips[0].hourlyRate,100)
  })
  await t.test('同一会话按页面返回取消记录，旧页保存设置、重试保留原账，拒绝同号覆盖和新版误删',async()=>{
    const guest=await request('revision')
    assert.deepEqual(guest,{account:null,cookie:undefined})
    const {book,revision,account}=await request('session',null,other)
    assert.deepEqual(await request('revision',null,other),{account,revision,cookie:undefined})
    const trip=book.trips[0]
    Object.assign(trip,{done:true,cancelled:true,
      deposit:{amount:100,plan:'returned',returned:100,applied:0,log:[{mode:'returned',amount:100,at:1}]},
      expenses:[{label:'车票',money:10,own:true}]})
    const change={account,book,revision,cardProfile:1,placeDetails:1}
    assert.equal((await request('book',{...change,cancellations:1},other)).revision,revision+1)
    assert.deepEqual(await full('revision',null,other),{account,revision:revision+1,cookie:undefined})
    const original=(await full('session',null,other)).book.trips[0]
    assert.equal(original.cancelled,true)
    assert.deepEqual(original,trip)
    const {book:old,revision:filtered}=await request('session',null,other)
    // 发布前误读完整本的旧页会忽略版本号未变的 session。无需触碰数据库就让它重新载入。
    assert.ok(filtered>revision+1)
    assert.deepEqual(await request('revision',null,other),{account,revision:filtered,cookie:undefined})
    assert.deepEqual(old.trips,[])
    assert.equal(old.id,'')
    old.profile.name='仅改资料'
    const from360={...change,revision:filtered,book:old,cancellations:1}
    for(let attempt=0;attempt<2;attempt++)assert.equal((await request('book',from360,other)).revision,filtered+1)
    assert.equal((await request('session',null,other)).revision,filtered+1)
    assert.deepEqual((await full('session',null,other)).book.trips,[original])
    delete trip.cancelled
    const collision={...change,revision:filtered+1}
    assert.match((await request('book',collision,other,409)).error,/已取消/)
    book.profile.name='从旧页修改'
    change.revision=revision+2
    for(const flags of [{},{cardProfile:undefined},{cardProfile:undefined,placeDetails:undefined}]){
      const result=await request('book',{...change,...flags},other)
      assert.equal(result.revision,++change.revision)
      const saved=(await full('session',null,other)).book
      assert.deepEqual(saved.trips[0],original)
      assert.equal(saved.profile.name,book.profile.name)
    }
    for(const trips of [[{...trip,paid:250}],[{...trip,done:false}]]){
      const result=await request('book',{...change,book:{...book,trips}},other,409)
      assert.match(result.error,/已取消/)
    }
    const block={id:trip.id,title:'私人安排',date:trip.date,start:600,end:780,buffer:0}
    await request('book',{...change,book:{...old,blocks:[block]}},other,409)
    for(const trips of [[],[trip],[{...original,paid:250}],[{...original,expenses:[]}]]){
      await full('book',{...change,cancellations:1,book:{...book,trips}},other,409)
    }
    const restored=await full('session',null,other)
    assert.equal(restored.revision,change.revision)
    assert.deepEqual(restored.book.trips,[original])
  })
  await t.test('旧版登录和桌面重开释放取消时段，月报只算正常单，V3.6.0 继续取消及重试不丢原账',async()=>{
    const {book,account,revision}=await full('session',null,other)
    const original=book.trips[0]
    const finished={...original,id:'finished',date:'2026-12-14',paid:350,expenses:[{label:'票',money:15,own:true}]}
    const upcoming={...original,id:'later',date:'2026-12-18',done:false,paid:50}
    delete finished.cancelled
    delete upcoming.cancelled
    book.trips.push(finished,upcoming)
    const change={account,revision,book,placeDetails:1,cardProfile:1,cancellations:1}
    await full('book',change,other)
    const legacy=await request('login',bob)
    const latest=await full('login',bob)
    const now=Date.parse('2026-12-15T01:00:00Z')
    for(const {book:data} of [legacy,latest,await request('handle?action=session',null,latest.cookie),
      await full('handle?action=session',null,legacy.cookie)]){
      const slots=Availability.suggest(data,data.trips,original.date,now)
      assert.deepEqual(slots,[{date:original.date,start:data.defaults.start,end:data.defaults.end}])
      assert.notDeepEqual(Availability.suggest(data,data.trips,upcoming.date,now),
        [{date:upcoming.date,start:data.defaults.start,end:data.defaults.end}])
      const month=Monthly.summarize(data.trips,'2026-12',now)
      assert.deepEqual([month.count,month.days,month.minutes,month.future],[1,1,210,1])
      assert.deepEqual(month.currencies,[{code:'CNY',count:1,fee:350,own:15,net:335,unpriced:0,unsettled:0}])
      assert.deepEqual(month.balances.CNY,{collect:0,refund:0,pending:0})
    }
    assert.equal(legacy.book.id,finished.id)
    assert.deepEqual(legacy.book.trips,[finished,upcoming])
    assert.deepEqual(latest.book.trips,[original,finished,upcoming])
    // V3.6.0 能新取消，但不会在读取时声明支持。写回时已有隐藏行程也必须保留。
    Object.assign(legacy.book.trips[1],{done:true,cancelled:true})
    const from360={...change,book:legacy.book,revision:legacy.revision}
    for(let i=0;i<2;i++)assert.equal((await request('book',from360,legacy.cookie)).revision,legacy.revision+1)
    await full('book',{...change,revision:latest.revision},latest.cookie,409)
    const saved=(await full('session',null,other)).book
    assert.equal(saved.trips.length,3)
    assert.deepEqual(saved.trips.find(t=>t.id===original.id),original)
    assert.deepEqual(saved.trips.find(t=>t.id===upcoming.id),{...upcoming,done:true,cancelled:true})
    assert.deepEqual((await request('session',null,other)).book.trips,[finished])
  })
  await t.test('运营概览只提供汇总，不返回账号与行程，按天按功能去重',async()=>{
    admin=(await requestAdmin('login',{password:adminPassword})).cookie
    assert.equal((await request('session',null,admin)).account,null)
    await request('activity',{feature:'trip',note:'私密资料'},member,400)
    await request('activity',{feature:'unknown'},member,400)
    for (const feature of ['open','trip','trip','bill']) await request('activity',{feature},member)
    const output=await requestAdmin('overview',null,admin)
    assert.equal(output.total,2)
    assert.equal(output.activeToday,2)
    assert.equal(output.activeWeek,2)
    assert.equal(output.features.find(row=>row.key==='trip').users,1)
    assert.equal(output.trend.at(-1).used,1)
    assert.equal(output.retention[0].eligible,0)
    assert.doesNotMatch(JSON.stringify(output),/绝不进入|手帖测试|password|username|user_id|profile/)
    assert.equal((await db.query("SELECT count(*)::int AS qty FROM activity WHERE feature='trip'"))[0].qty,1)
  })
  await t.test('账号明细仅管理员可读，按需提供登录名、日期和使用天数',async()=>{
    await requestAdmin('members',null,'',401)
    await requestAdmin('members',null,member,401)
    await request('members',null,admin,404)
    await requestAdmin('members',{},admin,404)
    for(const search of ['status=other','status=all&status=new','version=bad','version=current&version=older','page=','page=0','page=-1','page=1.5','page=1e2','page=1000001','page=1&page=2']){
      await requestAdmin('members?'+search,null,admin,400)
    }
    const result=await requestAdmin('members',null,admin)
    assert.equal(result.total,2)
    assert.equal(result.status,'all')
    assert.equal(result.page,1)
    assert.equal(result.hasMore,false)
    for(const [username,used] of [[alice.username,1],[bob.username,0]]){
      assert.deepEqual(result.items.find(row=>row.username===username),{
        username,registeredOn:result.today,lastActive:result.today,usedWeek:used,usedMonth:used,
        clientVersion:null,versionSeenOn:result.today,versionStatus:'legacy'
      })
    }
    const filtered=await requestAdmin('members?status=used&page=1',null,admin)
    assert.equal(filtered.total,1)
    assert.deepEqual(filtered.items.map(row=>row.username),[alice.username])
    assert.doesNotMatch(JSON.stringify(result),/绝不进入|password|profile|book|salt|hash|user_id|trip|bill|revision/)
  })
  await t.test('按最近实际页面版本区分账号，唤醒和重复上报不改手帖、活跃或使用统计',async()=>{
    const {version,build}=await (await fetch(origin+'/version.json')).json()
    const headers={'X-Walkbook-Version':version,'X-Walkbook-Build':build}
    const getList=async(filter='all')=>requestAdmin('members?version='+filter,null,admin)
    const observe=(cookie,metadata=headers,status=200)=>send('/api/revision',null,cookie,status,origin,true,metadata)
    const opened=(cookie,metadata=headers,status=200)=>send('/api/activity',{feature:'open'},cookie,status,origin,true,metadata)
    const before=await full('session',null,member)
    const original=await requestAdmin('overview',null,admin)
    const initial=await getList()
    assert.equal(initial.latestVersion,version)
    assert.deepEqual(initial.versions,{all:2,current:0,older:0,legacy:2,unknown:0})
    await opened('',headers,401)
    assert.equal((await observe('')).account,null)
    await opened(member)
    const current=await getList('current')
    assert.equal(current.total,1)
    assert.equal(current.items[0].username,alice.username)
    assert.equal(current.items[0].clientVersion,version)
    assert.equal(current.items[0].versionSeenOn,current.today)
    assert.doesNotMatch(JSON.stringify(current),new RegExp(build))
    const lower={...headers,'X-Walkbook-Version':'3.5.2'}
    await observe(other,lower)
    await observe(member)
    await opened(member)
    let old=await getList('older')
    assert.deepEqual(old.versions,{all:2,current:1,older:1,legacy:0,unknown:0})
    assert.deepEqual(old.items.map(row=>row.username),[bob.username])
    assert.equal(old.items[0].clientVersion,'3.5.2')
    await observe(member,{...headers,'X-Walkbook-Build':'f'.repeat(20)})
    assert.equal((await getList('older')).total,2)
    await observe(member)
    for(const invalid of [{'X-Walkbook-Version':version},{...headers,'X-Walkbook-Version':'3.06.3'},
      {...headers,'X-Walkbook-Version':'99999999999.0.1'},{...headers,'X-Walkbook-Build':'not-a-build'}]){
      await observe(member,invalid)
      await opened(member,invalid)
      assert.equal((await getList('current')).total,1)
    }
    // 同一账号从另一旧页切回，不再沿用上次最新版本或猜测具体版本。
    await observe(member,{})
    assert.deepEqual((await getList('legacy')).items.map(t=>t.username),[alice.username])
    await opened(member)
    await init(db)
    assert.equal((await getList('current')).total,1)
    assert.deepEqual(await full('session',null,member),before)
    assert.deepEqual(await requestAdmin('overview',null,admin),original)
    await db.query('UPDATE client_versions SET seen_on=$1::date - 35 WHERE user_id=(SELECT id FROM users WHERE username=$2)',[initial.today,bob.username])
    assert.equal((await getList('unknown')).total,1)
    await observe(member)
    assert.equal((await db.query('SELECT count(*)::int AS n FROM client_versions'))[0].n,1)
    // 模拟后端先切版、旧库尚未增表，原核对与活跃接口仍可用。
    await db.query('ALTER TABLE client_versions RENAME TO temporarily_unavailable')
    try{
      assert.equal((await observe(member)).revision,before.revision)
      assert.equal((await opened(member)).ok,true)
    }finally{await db.query('ALTER TABLE temporarily_unavailable RENAME TO client_versions')}
  })
  await t.test('访客按天去重并清除旧摘要，仅返回数量，账号活跃与留存不变',async()=>{
    const before=await requestAdmin('overview',null,admin)
    const day=before.today,token=randomBytes(16).toString('hex')
    assert.equal(before.trend.at(-1).guests,0)
    await request('guest-use',{day,token},member,409)
    await request('guest-use',{day,token},'',403,'https://other.invalid')
    await request('guest-use',{day,token,feature:'trip'},'',400)
    await request('guest-use',{day,token:'private'},'',400)
    await request('guest-use',{day:'2001-01-01',token},'',400)
    await db.query("INSERT INTO guest_seen VALUES ($1::date-1,'expired')",[day])
    await db.query('INSERT INTO guest_daily VALUES ($1::date-1,9),($1::date-35,1)',[day])
    const responses=await Promise.all([token,token,randomBytes(16).toString('hex')].map(value=>
      request('guest-use',{day,token:value})))
    for(const result of responses)assert.deepEqual(result,{ok:true,cookie:undefined})
    const seen=await db.query('SELECT digest FROM guest_seen')
    assert.equal(seen.length,2)
    for(const row of seen){
      assert.match(row.digest,/^[0-9a-f]{64}$/)
      assert.ok(!row.digest.includes(token))
    }
    assert.equal((await db.query('SELECT day FROM guest_daily')).length,2)
    const after=await requestAdmin('overview',null,admin)
    before.trend.at(-1).guests=2
    before.trend.at(-2).guests=9
    assert.deepEqual(after,before)
  })
  await t.test('访客和账号反馈、处理状态、回复、并发冲突及账号隔离',async()=>{
    const feedback={category:'idea',message:'希望回程卡可以加一行备注。'}
    await request('feedback',{...feedback,member:true},'',401)
    await request('feedback',{...feedback,member:false},member,409)
    assert.equal((await request('feedback',feedback,member)).member,true)
    assert.equal((await request('feedback',{category:'other',message:'匿名试用反馈'})).member,false)
    await request('feedback',{...feedback,category:'bad'},member,400)
    await request('feedback',{...feedback,message:' '},member,400)
    await request('feedback',{...feedback,message:'字'.repeat(801)},member,400)
    assert.equal((await request('feedback',null,other)).items.length,0)
    assert.equal((await requestAdmin('overview',null,admin)).pending,2)
    const feed=await requestAdmin('feedback?status=new&page=1',null,admin)
    assert.equal(feed.items.length,2)
    assert.doesNotMatch(JSON.stringify(feed),/手帖测试|username|user_id|绝不进入/)
    const memberMessage=feed.items.find(row=>row.member)
    const guestMessage=feed.items.find(row=>!row.member)
    const edit={id:memberMessage.id,status:'doing',reply:'收到，正在核对。',updatedAt:memberMessage.updatedAt}
    await requestAdmin('update',edit,member,401)
    await requestAdmin('update',edit,admin,403,'https://invalid.example')
    await requestAdmin('update',{...edit,reply:'字'.repeat(501)},admin,400)
    await requestAdmin('update',edit,admin)
    await requestAdmin('update',edit,admin,409)
    const own=(await request('feedback',null,member)).items
    assert.equal(own.length,1)
    assert.equal(own[0].reply,edit.reply)
    assert.equal(own[0].status,'doing')
    assert.equal((await request('feedback',null,other)).items.length,0)
    await requestAdmin('update',{id:guestMessage.id,status:'done',reply:'忽略',updatedAt:guestMessage.updatedAt},admin)
    assert.equal((await requestAdmin('feedback?status=done',null,admin)).items[0].reply,'')
    assert.equal((await requestAdmin('overview',null,admin)).pending,0)
    await requestAdmin('feedback?page=0',null,admin,400)
    await requestAdmin('feedback?status=bad',null,admin,400)
  })
  await t.test('反馈分页不会串页，访客限流',async()=>{
    for(let i=0;i<11;i++) await db.query("INSERT INTO feedback(id,category,message) VALUES (gen_random_uuid(),'bug',$1)",['临时反馈'+i])
    const first=await requestAdmin('feedback?status=new',null,admin)
    const second=await requestAdmin('feedback?status=new&page=2',null,admin)
    assert.equal(first.items.length,10)
    assert.equal(first.hasMore,true)
    assert.equal(second.items.length,1)
    assert.equal(second.hasMore,false)
    assert.equal(new Set([...first.items,...second.items].map(row=>row.id)).size,11)
    await db.query('DELETE FROM rate_limits')
    for(let i=0;i<8;i++) await request('feedback',{category:'idea',message:'确认限流'})
    await request('feedback',{category:'idea',message:'确认限流'},'',429)
  })
  await t.test('用户和后台会话独立，退出、再次登录与过期',async()=>{
    await requestAdmin('logout',{},admin)
    await requestAdmin('overview',null,admin,401)
    await requestAdmin('members',null,admin,401)
    assert.equal((await request('session',null,member)).account,alice.username)
    await request('logout',{},member)
    assert.equal((await request('session',null,member)).account,null)
    await request('book',{account:alice.username,revision:2,book},member,401)
    const relogin=await request('login',alice)
    assert.equal(relogin.revision,2)
    assert.equal(relogin.book.profile.name,book.profile.name)
    await db.query("UPDATE sessions SET expires_at=now()-interval '1 hour'")
    await request('feedback',null,relogin.cookie,401)
    assert.equal((await request('session',null,relogin.cookie)).account,null)
  })
  await t.test('取消单可先保留待协商定金，多代页面交替使用',async t=>{
    const latest=(route,data,cookie,status=200)=>send('/api/'+route,data,cookie,status,origin,true,{'X-Walkbook-Cancel-Deposits':'1'})
    const credentials={username:'取消单定金测试',password:randomPassword()}
    const {account,cookie,book,revision}=await latest('register',credentials)
    const current=()=>latest('session',null,cookie)
    const payload=({book,revision})=>({account,book,revision,placeDetails:1,cardProfile:1,cancellations:1})
    const save=(state,status=200)=>latest('book',payload(state),cookie,status)
    const sample={region:{...Book.japan,currency:'CNY'},title:'测试站',kind:'陪同',date:'2099-05-10',people:2,
      start:600,end:780,stops:[{title:'测试站',text:'北口'}],paid:80,price:300,
      extras:[{minutes:30,money:50}],expenses:[{label:'车票',own:true,money:17.5},{label:'门票',money:28,own:false}]}
    const order={...sample,id:'negotiation',deposit:{amount:100,plan:'returned',applied:15,returned:10,
      log:[{mode:'applied',amount:15,at:1},{mode:'returned',amount:10,at:2}]}}
    const ordinary={...sample,id:'ordinary',done:true,cancelled:true}
    const other={...sample,id:'other',date:'2099-05-11'}
    book.trips.push(order,ordinary,other)
    book.id=order.id
    await full('book',payload({book,revision}),cookie)
    const initial=await current()
    await t.test('仅完整视图确认手帖和版本可用于核对月报及备份',async()=>{
      for(const api of [latest,full,request]){
        for(const route of ['session','revision']){
          const result=await api(route,null,cookie)
          assert.equal(result.complete,api===latest?true:undefined)
          assert.equal((await api(route,null,'')).complete,undefined)
        }
      }
    })
    const original=initial.book.trips[0]
    const pending=structuredClone(initial)
    const trip=pending.book.trips[0]
    trip.cancelDeposit=Book.cancelDecision(trip,'later')
    Object.assign(trip,{done:true,cancelled:true})
    await t.test('首次取消保护原账和定金流水，允许同批追加与原请求重试',async()=>{
      for(const change of [
        t=>t.deposit.amount=90,t=>t.deposit.log[0].at=10,t=>t.deposit.log.reverse(),
        t=>t.expenses.pop(),t=>t.extras.pop(),t=>t.paid=0,t=>t.price=100,t=>t.region.currency='USD'
      ]){
        const altered=structuredClone(pending)
        change(altered.book.trips[0])
        assert.match((await save(altered,409)).error,/备份/)
      }
      await full('book',payload(pending),cookie,409)
      assert.deepEqual(await current(),initial)
      trip.paid+=5
      trip.expenses.push({label:'交通',money:6,own:true})
      trip.deposit.returned+=5
      trip.deposit.log.push({mode:'returned',at:3,amount:5})
      for(let i=0;i<2;i++)assert.equal((await save(pending)).revision,initial.revision+1)
      const saved=await current()
      assert.deepEqual(saved.book.trips[0],trip)
      assert.equal(Book.totals(trip).pending,70)
      assert.equal(Availability.check(saved.book,saved.book.trips,[{date:trip.date,start:trip.start,end:trip.end}]),'')
    })
    await t.test('登录、会话和唤醒按页面过滤。旧页保存补齐隐藏行程，拒绝冲突及可见归档误删',async()=>{
      const latestSession=await current()
      for(const [api,ids] of [[latest,[trip.id,ordinary.id,other.id]],[full,[ordinary.id,other.id]],[request,[other.id]]]){
        const login=await api('login',credentials)
        const page=await api('handle?action=session',null,cookie)
        assert.equal(page.complete,api===latest?true:undefined)
        assert.equal(login.complete,page.complete)
        assert.equal(page.revision,login.revision)
        assert.equal(page.revision,(await api('revision',null,login.cookie)).revision)
        assert.deepEqual(login.book,page.book)
        assert.deepEqual(page.book.trips.map(t=>t.id),ids)
        assert.equal(page.book.id,ids[0])
        if(api===latest)continue
        const collision=structuredClone(page)
        collision.book.trips.push(original)
        await api('book',payload(collision),cookie,409)
        if(api===full){
          const removed=structuredClone(page)
          removed.book.trips.shift()
          await api('book',payload(removed),cookie,409)
        }
        page.book.trips.find(t=>t.id===other.id).note='旧版核对'+ids.length
        for(let i=0;i<2;i++)assert.equal((await api('book',payload(page),cookie)).revision,page.revision+1)
        const fresh=await current()
        assert.deepEqual(fresh.book.trips.find(t=>t.id===trip.id),trip)
        assert.equal(fresh.book.trips.find(t=>t.id===other.id).note,'旧版核对'+ids.length)
        assert.equal((await api('revision',null,cookie)).revision,page.revision+1)
      }
      await save(latestSession,409)
    })
    await t.test('待协商只能一次确认。拒绝金额不符、连带改账、删除或恢复行程，并发确认仅保留一份',async()=>{
      const open=await current()
      const draft=change=>{
        const next=structuredClone(open)
        const row=next.book.trips.find(t=>t.id===trip.id)
        row.cancelDeposit=Book.cancelDecision(row,'partial','40.25')
        change(row,next.book)
        return next
      }
      for(const alter of [t=>t.cancelDeposit.retained++,t=>t.cancelDeposit.returned=-1,t=>t.cancelDeposit.at=-1]){
        await save(draft(alter),400)
      }
      for(const alter of [t=>t.paid++,t=>t.deposit.log[0].at++,t=>t.stops[0].text='变动',
        (t,b)=>b.trips.splice(b.trips.indexOf(t),1),
        t=>{delete t.cancelDeposit;delete t.cancelled;t.done=false}]){
        await save(draft(alter),409)
      }
      assert.deepEqual(await current(),open)
      const candidates=[draft(()=>{}),draft(t=>{t.cancelDeposit={returned:0,retained:70,at:4}})]
      const statuses=await Promise.all(candidates.map(item=>fetch(origin+'/api/book',{
        method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json',
          'X-Walkbook-Cancellations':'1','X-Walkbook-Cancel-Deposits':'1'},body:JSON.stringify(payload(item))
      }).then(res=>res.status)))
      assert.deepEqual([...statuses].sort(),[200,409])
      const winner=candidates[statuses.indexOf(200)],otherAttempt=candidates[statuses.indexOf(409)]
      assert.equal((await save(winner)).revision,open.revision+1)
      const final=await current()
      assert.deepEqual(final.book,winner.book)
      const resolved=final.book.trips.find(t=>t.id===trip.id)
      assert.deepEqual({...resolved,cancelDeposit:{pending:true}},trip)
      assert.equal(Book.totals(resolved).pending,0)
      await save({...otherAttempt,revision:final.revision},409)
      await save({...open,revision:final.revision},409)
      const old=await full('session',null,cookie)
      assert.equal(old.book.trips.some(t=>t.id===trip.id),false)
      assert.equal((await full('revision',null,cookie)).revision,old.revision)
      old.book.profile.name='更新旧页'
      await full('book',payload(old),cookie)
      assert.deepEqual((await current()).book.trips.find(t=>t.id===trip.id),resolved)
    })
  })
})

test('云函数只在入口匹配时提供后台，支持原始路径和 Vercel 重写参数',async()=>{
  const adminPath=randomBytes(16).toString('hex')
  const query=()=>{throw Error('此流程不能访问数据库')}
  async function invoke(url,params,configured=adminPath) {
    const app=createHandler({query,adminPath:configured,adminPassword:randomPassword()})
    const req={url,method:'GET',query:params,headers:{host:'walkbook.example'}}
    const res={setHeader(){},end(body){res.body=body}}
    await app(req,res)
    return res
  }
  for (const url of ['/'+adminPath,'/api/handle?entry='+adminPath+'&action=index.html']) {
    const page=await invoke(url)
    assert.equal(page.statusCode,200)
    assert.match(page.body,/管理员登录/)
  }
  const params={entry:adminPath,action:'index.html'}
  const page=await invoke('/api/handle',params)
  assert.equal(page.statusCode,200)
  assert.ok(page.body.includes('/'+adminPath+'/panel.js'))
  assert.equal((await invoke('/api/handle',{...params,action:'overview'})).statusCode,401)
  assert.equal((await invoke('/api/handle',{...params,entry:randomBytes(16).toString('hex')})).statusCode,404)
  assert.equal((await invoke('/api/handle',{action:'index.html'})).statusCode,404)
  assert.equal((await invoke('/api/handle',params,null)).statusCode,404)
  assert.equal((await invoke('/api/handle',{entry:'admin',action:'index.html'},'admin')).statusCode,404)
  assert.equal((await invoke('/api/handle',{...params,action:'../lib/schema.sql'})).statusCode,404)
})

test('云函数解析 Vercel 重写路径和 JSON，缺少管理员密码则禁止登录',async()=>{
  const adminPath=randomBytes(16).toString('hex')
  const app=createHandler({adminPath,query:()=>{throw Error('此流程不能访问数据库')}})
  const req={url:'/api/handle?action=session',method:'GET',headers:{host:'walkbook.example',origin:'https://walkbook.example','content-type':'application/json'}}
  const headers={}
  const res={setHeader:(key,value)=>{headers[key]=value},end:text=>{res.body=JSON.parse(text)}}
  await app(req,res)
  assert.equal(res.statusCode,200)
  assert.equal(res.body.account,null)
  req.method='POST'
  req.url='/api/handle'
  req.query={entry:adminPath,action:'login'}
  req.body={password:'测试'}
  await app(req,res)
  assert.equal(res.statusCode,503)
  req.headers.origin='http://walkbook.example'
  await app(req,res)
  assert.equal(res.statusCode,403)
  const ctx=context(req,res,null,false,randomPassword())
  ctx.setCookie('admin','a'.repeat(64))
  assert.match(headers['Set-Cookie'],/^__Host-walkbook_admin=.*HttpOnly.*Path=\/.*SameSite=Lax.*Secure/)
  ctx.setCookie('user','b'.repeat(64))
  assert.match(headers['Set-Cookie'],/^__Host-walkbook_user=.*HttpOnly.*Secure/)
  assert.equal(ctx.adminDigest('token')===context(req,res,null,false,randomPassword()).adminDigest('token'),false)
})

