
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {execFileSync} = require('node:child_process')
const {adminReady} = require('../lib/auth')
const {validAdminPath} = require('../lib/dashboard')
const {initializeNeon} = require('./init')
const {writeRelease} = require('./release')
const root = path.join(__dirname,'..')
async function build() {
  for (const folder of ['api','lib','public','dashboard','scripts']) {
    for (const file of fs.readdirSync(path.join(root,folder))) {
      if (file.endsWith('.js')) execFileSync(process.execPath,['--check',path.join(root,folder,file)])
    }
  }
  for (const folder of ['public','dashboard']) {
    const file = path.join(root,folder,'index.html')
    const html = fs.readFileSync(file,'utf8')
    if (folder==='public' && !html.includes('data-server="1"')) throw Error('首页缺少账号入口。')
    for (const match of html.matchAll(/(?:src|href)="(\/?[^"?#]*)(?:\?[^"]*)?"/g)) {
      const target = match[1].startsWith('/') ? path.join(root,'public',match[1]) : path.join(path.dirname(file),match[1])
      if (!fs.existsSync(target)) throw Error('找不到静态资源 '+match[1])
    }
  }
  const manifest = JSON.parse(fs.readFileSync(path.join(root,'public/manifest.webmanifest'),'utf8'))
  for (const icon of manifest.icons) {
    const png = fs.readFileSync(path.join(root,'public',icon.src))
    if (png.readUInt32BE(16)+'x'+png.readUInt32BE(20)!==icon.sizes) throw Error('图标尺寸不符 '+icon.src)
  }
  writeRelease()
  console.log('网页资源及 JavaScript 语法检查通过。已生成 dist 目录。')
  if (process.env.VERCEL_ENV==='production') {
    if (!validAdminPath(process.env.ADMIN_PATH)) throw Error('请在 Production 设置 ADMIN_PATH，需为 32 位小写十六进制字符，不含斜杠。')
    if (!adminReady(process.env.ADMIN_PASSWORD)) throw Error('请在 Production 设置独立的 ADMIN_PASSWORD，需 24 到 128 位，首尾不含空格。')
    await initializeNeon()
  } else {
    console.log('非正式构建，跳过云数据库初始化。')
  }
}
build().catch(err=>{console.error(err.message); process.exitCode=1})

