
'use strict'
const {connect} = require('../lib/database')
const {createHandler} = require('../lib/service')
const {fail} = require('../lib/auth')
let database
function query(text,params) {
  if (!process.env.DATABASE_URL) fail(503,'当前部署还没有连接数据库，请使用正式的手帖地址。')
  if (!database) database = connect(process.env.DATABASE_URL)
  return database.query(text,params)
}
function getRelease() {
  // 和静态首页共用构建标记。独立运行函数没有构建产物时仍可按包版本比较。
  try { return require('../dist/version.json') } catch { return null }
}
module.exports = createHandler({query,getRelease,adminPassword:process.env.ADMIN_PASSWORD,adminPath:process.env.ADMIN_PATH})

