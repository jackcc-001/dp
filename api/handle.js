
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
module.exports = createHandler({query,adminPassword:process.env.ADMIN_PASSWORD,adminPath:process.env.ADMIN_PATH})

