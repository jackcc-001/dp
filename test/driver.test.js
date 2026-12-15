
'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {randomBytes} = require('node:crypto')
const {neonConfig} = require('@neondatabase/serverless')
const {PGlite} = require('@electric-sql/pglite')
const {init} = require('../scripts/init')
const {connect} = require('../lib/database')
const {signIn} = require('../lib/auth')
const {overview} = require('../lib/metrics')

// 验证真实 Neon 驱动的参数、建表批次和返回类型，HTTP 传输层用本机 PostgreSQL 代替。
test('Neon HTTP 驱动与本机 PostgreSQL 对接，重复建表保留账号', async t=>{
  const sql = new PGlite()
  const previous = neonConfig.fetchFunction
  t.after(async()=>{neonConfig.fetchFunction=previous; await sql.close()})
  function field(value) {
    if (value===null) return null
    if (typeof value==='object') return JSON.stringify(value)
    if (typeof value==='boolean') return value ? 't' : 'f'
    return String(value)
  }
  async function run(db,statement) {
    const result = await db.query(statement.query,statement.params,{rowMode:'array'})
    return {fields:result.fields,rows:result.rows.map(row=>row.map(field))}
  }
  neonConfig.fetchFunction = async (url,options)=>{
    const payload=JSON.parse(options.body)
    if (!payload.queries) return Response.json(await run(sql,payload))
    const results=await sql.transaction(async tx=>{
      const outputs=[]
      for (const query of payload.queries) outputs.push(await run(tx,query))
      return outputs
    })
    return Response.json({results})
  }
  const db=connect('postgresql://test:stub@db.example.invalid/neon?sslmode=require')
  await init(db)
  const ctx={query:db.query,address:'local',sid:'',today:'2026-12-15',setCookie(){}}
  const user=await signIn(ctx,{username:'驱动测试',password:randomBytes(20).toString('hex')},true)
  assert.equal(user.book.region.city,'东京')
  assert.equal(user.revision,0)
  await init(db)
  const output=await overview(db.query,ctx.today)
  assert.equal(output.total,1)
  assert.equal(output.activeToday,1)
  assert.equal(output.repeatWeek,0)
  assert.equal(output.trend.at(-1).day,ctx.today)
})

