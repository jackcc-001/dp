
'use strict'
const {neon} = require('@neondatabase/serverless')

// Neon HTTP 驱动直接返回行数组。连接字符串只在服务端读取。
function connect(url) {
  if (!url) throw new Error('缺少 DATABASE_URL，请连接一个独立的 Neon 项目。')
  const sql = neon(url)
  return {
    query: (text, params = []) => sql.query(text, params),
    migrate: async statements => {
      await sql.transaction(statements.map(statement => sql.query(statement, [])))
    }
  }
}

module.exports = {connect}

