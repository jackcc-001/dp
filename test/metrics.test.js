'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID, randomBytes } = require('node:crypto')
const { readFileSync } = require('node:fs')
const { PGlite } = require('@electric-sql/pglite')
const { overview, features, analysis, members } = require('../lib/metrics')
const { init } = require('../scripts/init')
const { createHandler } = require('../lib/service')
const { context: authContext } = require('../lib/auth')

const completed = ['trip', 'schedule', 'bill', 'poster', 'returncard', 'share',
  'trip_create', 'reply_copy', 'reuse', 'month_report', 'favorite']

test('账号明细按日本日期计算实际使用天数，筛选与翻页共用同一统计口径', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  const query = async (sql, params) => (await db.query(sql, params)).rows
  const today = '2026-01-02'
  const list = (status='all',page=1) => members(query,today,status,page)
  await db.exec(`
    SET TIME ZONE 'America/New_York';
    CREATE TABLE users (id uuid PRIMARY KEY, username text NOT NULL UNIQUE, registered_on date NOT NULL);
    CREATE TABLE activity (user_id uuid, day date, feature text, PRIMARY KEY(user_id, day, feature));
    CREATE TABLE client_versions (user_id uuid PRIMARY KEY, version text, build text, seen_on date NOT NULL);
  `)
  const latestVersion=require('../package.json').version
  const unknown=count=>({all:count,current:0,older:0,legacy:0,unknown:count})
  assert.deepEqual(await list(),{today,status:'all',page:1,total:0,hasMore:false,items:[],
    latestVersion,versionFilter:'all',versions:unknown(0)})
  async function member(username, offset, events) {
    const id = randomUUID()
    await query('INSERT INTO users VALUES ($1, $2, $3::date + $4::int)',[id,username,today,offset])
    for(const [day,feature] of events){
      await query('INSERT INTO activity VALUES ($1, $2::date + $3::int, $4)',[id,today,day,feature])
    }
  }
  await member('new',0,[[0,'open']])
  await member('regular',-40,[[-30,'bill'],[-29,'poster'],[-7,'share'],[-6,'trip'],[-6,'trip_create'],
    [-2,'schedule_view'],[-1,'reply_copy'],[0,'poster_start'],[1,'trip']])
  await member('once',-10,[[-6,'trip'],[-6,'bill']])
  await member('future',1,[[1,'trip']])
  await member('inactive',-41,[[-35,'open']])
  await member('older',-42,[[-34,'bill']])
  const all = await list()
  assert.equal(all.total,5)
  assert.deepEqual(all.items.map(row=>row.username),['new','once','regular','inactive','older'])
  const byName = name => all.items.find(row=>row.username===name)
  assert.deepEqual(byName('regular'),{
    username:'regular',registeredOn:'2025-11-23',lastActive:today,usedWeek:2,usedMonth:4,
    clientVersion:null,versionSeenOn:null,versionStatus:'unknown'
  })
  assert.equal(byName('new').usedMonth,0)
  assert.equal(byName('once').usedWeek,1)
  assert.equal(byName('inactive').lastActive,null)
  assert.equal(byName('older').lastActive,'2025-11-29')
  assert.equal(byName('older').usedMonth,0)
  for(const [status,names] of Object.entries({
    new:['new'], today:['new','regular'], week:['new','regular','once'], used:['regular','once'], repeat:['regular']
  })){
    const filtered = await list(status)
    assert.equal(filtered.total,names.length)
    assert.deepEqual(filtered.items.map(row=>row.username),names)
  }
  for(let i=0;i<10;i++)await member('guest'+i,0,[[0,'open']])
  const first=await list('new'), second=await list('new',2)
  assert.equal(first.total,11)
  assert.equal(first.items.length,10)
  assert.equal(first.hasMore,true)
  assert.equal(second.hasMore,false)
  assert.deepEqual(second.items,[byName('new')])
  assert.deepEqual(await list('new',3),{today,status:'new',page:3,total:11,hasMore:false,items:[],
    latestVersion,versionFilter:'all',versions:unknown(11)})
})

test('按账号筛选最近版本，分布按活跃范围汇总，区分已知旧版、未报版本和无记录', async t=>{
  const db = new PGlite()
  t.after(()=>db.close())
  const query = async (sql, params) => (await db.query(sql, params)).rows
  const today='2026-01-02'
  const release={version:'3.10.12',build:'a'.repeat(20)}
  const list=(filter='all',page=1,status='all',target=release)=>members(query,today,status,page,filter,target)
  await db.exec(`
    SET TIME ZONE 'America/New_York';
    CREATE TABLE users (id uuid PRIMARY KEY, username text NOT NULL UNIQUE, registered_on date NOT NULL);
    CREATE TABLE activity (user_id uuid, day date, feature text, PRIMARY KEY(user_id, day, feature));
    CREATE TABLE client_versions (user_id uuid PRIMARY KEY, version text, build text, seen_on date NOT NULL);
  `)
  async function add(name,version,build,offset=0,activity=false) {
    const id=randomUUID()
    await query('INSERT INTO users VALUES ($1,$2,$3::date-50)',[id,name,today])
    if(version!==undefined)await query('INSERT INTO client_versions VALUES ($1,$2,$3,$4::date+$5::int)',
      [id,version,build,today,offset])
    if(activity)await query(`INSERT INTO activity VALUES ($1,$2::date,'open'),($1,$2::date,'trip'),
      ($1,$2::date-1,'bill')`,[id,today])
  }
  await add('current',release.version,release.build,0,true)
  await add('rebuild',release.version,'b'.repeat(20),0,true)
  await add('minor','3.9.99',release.build,-34)
  await add('patch','3.10.9',release.build,0,true)
  await add('legacy',null,null,0,true)
  await add('empty')
  await add('expired','3.9.2',release.build,-35)
  await add('tomorrow','3.9.2',release.build,1)
  await add('higher','3.11.0',release.build)
  const all=await list()
  const byName=name=>all.items.find(row=>row.username===name)
  assert.deepEqual(all.versions,{all:9,current:1,older:3,legacy:1,unknown:4})
  assert.equal(all.latestVersion,'3.10.12')
  assert.equal(byName('current').versionSeenOn,today)
  assert.equal(byName('current').usedWeek,2)
  assert.equal(byName('minor').versionSeenOn,'2025-11-29')
  assert.equal(byName('minor').clientVersion,'3.9.99')
  assert.equal(byName('legacy').versionSeenOn,today)
  assert.equal(byName('legacy').clientVersion,null)
  for(const name of ['expired','empty','tomorrow']){
    assert.equal(byName(name).versionSeenOn,null)
    assert.equal(byName(name).clientVersion,null)
  }
  assert.equal(byName('higher').clientVersion,'3.11.0')
  assert.doesNotMatch(JSON.stringify(all),/user_id|[a-f0-9]{20}/)
  for(const [filter,names] of Object.entries({current:['current'],older:['minor','patch','rebuild'],
    legacy:['legacy'],unknown:['empty','expired','higher','tomorrow']})){
    const group=await list(filter)
    assert.equal(group.versionFilter,filter)
    assert.equal(group.total,names.length)
    assert.deepEqual(group.items.map(row=>row.username),names)
    assert.ok(group.items.every(row=>row.versionStatus===filter))
    assert.deepEqual(group.versions,all.versions)
  }
  const fallback=await list('current',1,'all',{...release,build:null})
  assert.deepEqual(fallback.items.map(row=>row.username),['current','rebuild'])
  for(let i=0;i<10;i++)await add('added'+i,'3.9.0',release.build,0,true)
  const a=await list('older',1,'repeat'),b=await list('older',2,'repeat')
  assert.deepEqual(a.versions,{all:14,current:1,older:12,legacy:1,unknown:0})
  assert.deepEqual(b.versions,a.versions)
  assert.equal(a.total,12)
  assert.equal(a.items.length,10)
  assert.equal(a.hasMore,true)
  assert.equal(b.hasMore,false)
  assert.deepEqual(b.items.map(row=>row.username),['patch','rebuild'])
})

test('运营统计按日本自然日和账号去重', async context => {
  const database = new PGlite()
  context.after(() => database.close())
  async function query(sql, params = []) {
    return (await database.query(sql, params)).rows
  }
  // 只提供统计所需列。即使数据库会话不在日本时区，也以传入的日期为准。
  const today = '2026-01-02'
  await database.exec(`
    SET TIME ZONE 'America/New_York';
    CREATE TABLE users (id uuid PRIMARY KEY, registered_on date NOT NULL);
    CREATE TABLE activity (user_id uuid, day date, feature text, PRIMARY KEY(user_id, day, feature));
    CREATE TABLE guest_daily (day date PRIMARY KEY, used integer NOT NULL);
    CREATE TABLE feedback (id uuid PRIMARY KEY, status text NOT NULL);
  `)

  await context.test('空账号无分母，趋势补齐跨年的 14 天', async () => {
    const empty = await overview(query, today)
    assert.deepEqual(features, ['open', ...completed, 'schedule_view', 'trip_start', 'poster_start', 'reply_start'])
    assert.deepEqual(empty, {
      today, total: 0, activeToday: 0, newToday: 0, activeWeek: 0, usedWeek: 0, repeatWeek: 0, pending: 0,
      retention: [
        { offset: 1, eligible: 0, returned: 0, used: 0 },
        { offset: 2, eligible: 0, returned: 0, used: 0 }
      ],
      trend: Array.from({length: 14}, (_, index) => ({
        day: new Date(Date.UTC(2025, 11, 20 + index)).toISOString().slice(0, 10),
        active: 0, registered: 0, used: 0, guests: 0
      })),
      features: completed.map(key => ({key, users: 0}))
    })
    const idle = await analysis(query, today)
    assert.deepEqual(idle.firstWeek, {eligible: 0, used: 0, repeated: 0})
    assert.deepEqual(idle.secondWeek, {eligible: 0, used: 0, activated: 0, continued: 0})
    assert.ok(idle.features.every(row => !row.users && !row.repeated))
    assert.ok(idle.steps.every(row => !row.started && !row.completed))
  })

  // 每行代表一个账号，日期数字为相对 today 的偏移量。
  async function member(registered, visits) {
    const id = randomUUID()
    await query('INSERT INTO users VALUES ($1, $2::date + $3::int)', [id, today, registered])
    for (const [relativeDay, ...actions] of visits) {
      for (const feature of actions) {
        await query('INSERT INTO activity VALUES ($1, $2::date + $3::int, $4)', [id, today, relativeDay, feature])
      }
    }
  }
  await member(-31, [[-30, 'trip'], [-29, 'bill'], [-14, 'share'], [-13, 'returncard'],
    [-7, 'schedule'], [-6, 'open', 'trip', 'bill'], [-5, 'trip'], [1, 'schedule']])
  await member(-30, [[-29, 'open'], [-28, 'trip', 'bill']])
  await member(-7, [])
  await member(-3, [[-2, 'open', 'trip', 'bill'], [-1, 'open']])
  await member(-2, [[-1, 'bill'], [0, 'open', 'bill']])
  await member(-1, [[0, 'open', 'share']])
  await member(0, [[0, 'open']])
  await member(0, [])
  await query("INSERT INTO guest_daily VALUES ('2026-01-01',8),('2026-01-02',4)")
  for (const status of ['new', 'new', 'doing', 'done']) {
    await query('INSERT INTO feedback VALUES ($1, $2)', [randomUUID(), status])
  }

  const stats = await overview(query, today)
  await context.test('仅纳入完整观察日，区分打开、使用功能和没有回访', () => {
    assert.deepEqual(stats.retention, [
      { offset: 1, eligible: 4, returned: 3, used: 2 },
      { offset: 2, eligible: 3, returned: 2, used: 1 }
    ])
  })
  await context.test('多次使用和多个功能不会重复计入日活、周活或同一功能人数', () => {
    assert.equal(stats.total, 8)
    assert.equal(stats.activeToday, 3)
    assert.equal(stats.newToday, 2)
    assert.equal(stats.activeWeek, 5)
    assert.equal(stats.usedWeek, 4)
    assert.equal(stats.repeatWeek, 2)
    assert.equal(stats.pending, 2)
    assert.deepEqual(stats.trend[0], {day: '2025-12-20', active: 1, registered: 0, used: 1, guests: 0})
    assert.deepEqual(stats.trend.at(-2), {day: '2026-01-01', active: 2, registered: 1, used: 1, guests: 8})
    assert.deepEqual(stats.trend.at(-1), {day: today, active: 3, registered: 2, used: 2, guests: 4})
    assert.deepEqual(stats.features, [
      {key: 'trip', users: 2}, {key: 'schedule', users: 0}, {key: 'bill', users: 3},
      {key: 'poster', users: 0}, {key: 'returncard', users: 0}, {key: 'share', users: 1},
      {key: 'trip_create', users: 0}, {key: 'reply_copy', users: 0}, {key: 'reuse', users: 0},
      {key: 'month_report', users: 0}, {key: 'favorite', users: 0}
    ])
  })
  await context.test('跨过午夜后移出 30 天前的注册，并计入刚结束的观察日', async () => {
    const tomorrow = await overview(query, '2026-01-03')
    assert.deepEqual(tomorrow.retention, [
      { offset: 1, eligible: 4, returned: 3, used: 3 },
      { offset: 2, eligible: 3, returned: 2, used: 1 }
    ])
  })
  await context.test('打开编辑界面、查看档期计为回访，不能当作实际操作', async () => {
    await database.exec('TRUNCATE users, activity')
    await member(-3, [[-2, 'trip_start', 'poster_start', 'reply_start'], [-1, 'schedule_view'], [0, 'reply_copy']])
    const view = await overview(query, today)
    assert.deepEqual(view.retention, [
      {offset: 1, eligible: 1, returned: 1, used: 0},
      {offset: 2, eligible: 1, returned: 1, used: 0}
    ])
    assert.equal(view.usedWeek, 1)
    assert.equal(view.repeatWeek, 0)
    assert.equal(view.features.find(row => row.key === 'reply_copy').users, 1)
    const detail = await analysis(query, today)
    assert.equal(detail.used, 0)
    assert.equal(detail.features.find(row => row.key === 'schedule_view').users, 1)
    assert.equal(detail.features.find(row => row.key === 'reply_copy').users, 0)
  })
  await context.test('首周、次周均观察到期后才纳入，分开看次周使用和首周用户继续使用', async () => {
    await database.exec('TRUNCATE users, activity')
    await member(-31, [[-30, 'trip']])
    await member(-30, [[-30, 'trip_create','trip','reuse'], [-24,'bill'], [-17,'favorite']])
    await member(-14, [[-14,'trip_start'], [-8,'schedule_view'], [-7,'reply_copy'], [-1,'month_report']])
    await member(-14, [[-14,'trip','bill'], [-1,'schedule_view']])
    await member(-13, [[-13,'trip'], [-6,'bill']])
    await member(-7, [[-7,'month_report'], [-1,'bill']])
    await member(-6, [[-4,'trip']])
    const detail = await analysis(query, today)
    assert.deepEqual(detail.firstWeek, {eligible: 5, used: 4, repeated: 2})
    assert.deepEqual(detail.secondWeek, {eligible: 3, used: 2, activated: 2, continued: 1})
  })
  await context.test('分清跨日新建和编辑、制卡与新建的顺序、同日完成及四周连续使用', async () => {
    await database.exec('TRUNCATE users, activity')
    await member(-30, [[-30,'trip_create'], [-28,'poster','poster_start'], [-7,'trip_start'],
      [-2,'poster','poster_start'], [-1,'trip_create','trip_start']])
    await member(-30, [[-27,'trip_create','trip'], [-6,'poster','poster_start','trip_create','trip_start'],
      [-5,'poster','poster_start']])
    await member(-30, [[-28,'trip_create'], [-2,'poster','poster_start','trip','trip_start','reply_start'],
      [-1,'reply_copy'], [0,'trip_create']])
    await member(-30, [[-7,'poster_start','reply_start','reply_copy'], [-3,'poster_start'],
      [-2,'poster','poster_start'], [-1,'reply_start']])
    await member(-31, [[-27,'poster'], [-7,'poster_start'], [-6,'poster'], [-4,'schedule_view'],
      [-3,'schedule_view'], [-2,'reply_start']])
    await member(-31, [[-28,'favorite'], [-20,'reply_copy'], [-14,'month_report'], [-7,'bill'], [0,'trip_create']])
    const detail = await analysis(query, today)
    assert.equal(detail.used, 6)
    assert.equal(detail.consistent, 1)
    assert.deepEqual(detail.cards, {users: 4, missing: 1, earlier: 1, same: 1, later: 1})
    const feature = key => detail.features.find(row => row.key === key)
    assert.deepEqual(feature('trip_create'), {key: 'trip_create', users: 3, repeated: 1})
    assert.deepEqual(feature('poster'), {key: 'poster', users: 5, repeated: 3})
    assert.deepEqual(feature('schedule_view'), {key: 'schedule_view', users: 1, repeated: 1})
    assert.deepEqual(detail.steps, [
      {key:'trip_start', started:3, completed:2},
      {key:'poster_start', started:5, completed:4},
      {key:'reply_start', started:3, completed:1}
    ])
    assert.doesNotMatch(JSON.stringify(detail), /user_id|username|book|profile|guest|[a-f0-9]{8}-[a-f0-9]{4}/)
  })
})

async function activityCheck(db) {
  const { rows } = await db.query(`
    SELECT oid FROM pg_constraint
    WHERE conrelid = 'activity'::regclass AND conname = 'activity_feature_check' AND convalidated
  `)
  assert.equal(rows.length, 1)
  return rows[0].oid
}

test('SQL Editor 整份执行可初始化空库，重复执行保留同一个活动约束', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  const schema = readFileSync(require.resolve('../lib/schema.sql'), 'utf8')
  await db.exec(schema)
  const installed = await activityCheck(db)
  await db.exec(schema)
  assert.equal(await activityCheck(db), installed)
})

test('旧库连续升级保留活动，新增事件按日去重，分析接口只允许管理员', async t => {
  const db = new PGlite()
  t.after(() => db.close())
  const query = async (sql,params=[]) => (await db.query(sql,params)).rows
  const migrate = statements => db.transaction(async tx => {
    for (const sql of statements) await tx.exec(sql)
  })
  await db.exec(`
    CREATE TABLE users (id uuid PRIMARY KEY, registered_on date NOT NULL);
    CREATE TABLE activity (
      user_id uuid NOT NULL REFERENCES users(id), day date NOT NULL,
      feature text NOT NULL CHECK (feature IN ('open','trip','schedule','bill','poster','returncard','share')),
      PRIMARY KEY(user_id, day, feature)
    );
  `)
  const userId=randomUUID()
  const adminPath=randomBytes(16).toString('hex'), adminPassword=randomBytes(20).toString('hex')
  const handler=createHandler({query,adminPath,adminPassword})
  const headers={host:'test.invalid',origin:'https://test.invalid','content-type':'application/json'}
  const userToken=randomBytes(32).toString('hex')
  const cookie='__Host-walkbook_user='+userToken
  const {today,sid}=authContext({headers:{...headers,cookie}},null,query,false,adminPassword)
  await query('INSERT INTO users VALUES ($1,$2::date - 9)',[userId,today])
  await query("INSERT INTO activity VALUES ($1,$2::date-1,'poster')",[userId,today])
  const previous = await activityCheck(db)
  await init({migrate})
  const installed = await activityCheck(db)
  assert.notEqual(installed, previous)
  await query("INSERT INTO sessions VALUES ($1,$2,now()+interval '1 hour')",[sid,userId])
  async function request(path,body,session,status){
    const req={url:path,method:body?'POST':'GET',headers:{...headers,cookie:session},body}
    const res={setHeader(k,v){if(k==='Set-Cookie')this.cookie=v.split(';')[0]},end(value){this.body=JSON.parse(value)}}
    await handler(req,res)
    assert.equal(res.statusCode,status,res.body.error)
    return res
  }
  const endpoint='/'+adminPath+'/analysis'
  await request(endpoint,null,'',401)
  await request(endpoint,null,cookie,401)
  await request('/api/analysis',null,cookie,404)
  await request('/api/activity',{feature:'trip_create',note:'隐私'},cookie,400)
  for(const feature of [...features,'trip_create'])await request('/api/activity',{feature},cookie,200)
  await init({migrate})
  assert.equal(await activityCheck(db), installed)
  const [{n}]=await query('SELECT count(*)::int AS n FROM activity')
  assert.equal(n,features.length+1)
  await assert.rejects(query("INSERT INTO activity VALUES ($1,$2,'bad_feature')",[userId,today]), {code:'23514'})
  const login=await request('/'+adminPath+'/login',{password:adminPassword},'',200)
  const {body}=await request(endpoint,null,login.cookie,200)
  assert.equal(body.features.find(row=>row.key==='poster').users,1)
  assert.equal(body.cards.users,0)
  assert.ok(!JSON.stringify(body).includes(userId))
})
