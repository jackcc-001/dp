'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { PGlite } = require('@electric-sql/pglite')
const { overview, features } = require('../lib/metrics')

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
    assert.deepEqual(features, ['open', 'trip', 'schedule', 'bill', 'poster', 'returncard', 'share'])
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
      features: features.slice(1).map(key => ({key, users: 0}))
    })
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
      {key: 'poster', users: 0}, {key: 'returncard', users: 0}, {key: 'share', users: 1}
    ])
  })
  await context.test('跨过午夜后移出 30 天前的注册，并计入刚结束的观察日', async () => {
    const tomorrow = await overview(query, '2026-01-03')
    assert.deepEqual(tomorrow.retention, [
      { offset: 1, eligible: 4, returned: 3, used: 3 },
      { offset: 2, eligible: 3, returned: 2, used: 1 }
    ])
  })
})
