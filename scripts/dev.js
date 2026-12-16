
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const {randomBytes} = require('node:crypto')
const {parseEnv} = require('node:util')
const {createHandler} = require('../lib/service')
const {adminReady} = require('../lib/auth')
const {validAdminPath} = require('../lib/dashboard')
const {localDB} = require('./local-db')
const {releaseFiles} = require('./release')
const config = require('../vercel.json')
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'}
const root=path.join(__dirname,'../public')
function staticFiles(req,res) {
  const url = new URL(req.url,'http://localhost')
  let file = url.pathname
  if (file==='/') file='/index.html'
  res.setHeader('Cache-Control','no-store')
  const mime=file==='/version.json' ? 'application/json; charset=utf-8' : types[path.extname(file)]
  if (!mime || !/^\/[\w-]+\.[a-z]+$/.test(file) || !['GET','HEAD'].includes(req.method)) {
    res.writeHead(404)
    res.end()
    return
  }
  try {
    const data = file==='/index.html' || file==='/version.json'
      ? releaseFiles().get(file.slice(1))
      : fs.readFileSync(path.join(root,file))
    res.setHeader('Content-Type',mime)
    res.end(req.method==='HEAD' ? undefined : data)
  } catch (err) {
    res.writeHead(err.code==='ENOENT' ? 404 : 500)
    res.end()
  }
}

async function start({port=51849,adminPassword,adminPath=randomBytes(16).toString('hex'),directory}) {
  if (!validAdminPath(adminPath)) throw Error('ADMIN_PATH 需为 32 位小写十六进制字符，不含斜杠。')
  const db = await localDB(directory)
  let api
  const server = http.createServer((req,res)=>{
    for (const header of config.headers[0].headers) res.setHeader(header.key,header.value)
    if (req.url.startsWith('/api/') || req.url.startsWith('/'+adminPath)) return api(req,res)
    staticFiles(req,res)
  })
  await new Promise((resolve,reject)=>{
    server.once('error',reject)
    server.listen(port,'127.0.0.1',resolve)
  })
  const origin='http://127.0.0.1:'+server.address().port
  api=createHandler({query:db.query,adminPassword,adminPath,localOrigin:origin,
    getRelease:()=>JSON.parse(releaseFiles().get('version.json'))})
  async function close() {
    await new Promise(resolve=>server.close(resolve))
    await db.close()
  }
  return {origin,db,close,adminPath}
}
async function main() {
  const adminPassword = process.env.ADMIN_PASSWORD || randomBytes(18).toString('base64url')
  if (!adminReady(adminPassword)) throw Error('请设置 24 至 128 位管理密码，首尾不能有空格。')
  const localEnv = path.join(__dirname,'../.env.local')
  const adminPath = process.env.ADMIN_PATH || (fs.existsSync(localEnv) ? parseEnv(fs.readFileSync(localEnv,'utf8')).ADMIN_PATH : undefined)
  const directory = process.env.TEMP_DB==='1' ? undefined : path.join(__dirname,'../local-data')
  const service = await start({port:Number(process.env.PORT || 51849),adminPassword,adminPath,directory})
  console.log('带路手帖本机版 '+service.origin+'/')
  console.log('本机后台 '+service.origin+'/'+service.adminPath+'/')
  if (!process.env.ADMIN_PASSWORD) console.log('仅供本次本机使用的管理密码 '+adminPassword)
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,async()=>{await service.close();process.exit(0)})
}
if (require.main===module) main().catch(err=>{console.error(err.message);process.exitCode=1})
module.exports = {start}

