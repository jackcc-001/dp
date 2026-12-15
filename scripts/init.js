
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {connect} = require('../lib/database')

async function init(database) {
  // 只读取随包的 SQL。末尾每个 -- migration 后是一条完整语句，保留 DO 块内部的分号。
  const source = fs.readFileSync(path.join(__dirname,'../lib/schema.sql'),'utf8')
  const [schema, ...migrations] = source.split(/^-- migration$/m)
  const statements = schema.split(';').concat(migrations).map(line => line.trim()).filter(Boolean)
  await database.migrate(statements)
}
async function initializeNeon() {
  if (!process.env.DATABASE_URL) throw Error('未设置 DATABASE_URL，请在 Vercel 的 Production 环境中添加 Neon 连接串。')
  try {
    await init(connect(process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL))
    console.log('Neon 数据表已就绪。')
  } catch (err) {
    throw Error('Neon 建表失败。请核对连接、权限和数据库是否独立。'+(err.code || ''))
  }
}
if (require.main === module) initializeNeon().catch(err => {console.error(err.message); process.exitCode=1})
module.exports = {init,initializeNeon}

