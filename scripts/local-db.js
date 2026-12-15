
'use strict'
// 仅供本机开发和测试。云端函数只使用 Neon。
const {PGlite} = require('@electric-sql/pglite')
const {init} = require('./init')
async function localDB(directory) {
  const db = new PGlite(directory)
  const adapter = {
    query: async (text,params=[]) => (await db.query(text,params)).rows,
    migrate: statements => db.transaction(async tx => {
      for (const statement of statements) await tx.exec(statement)
    }),
    close: () => db.close()
  }
  await init(adapter)
  return adapter
}
module.exports = {localDB}

