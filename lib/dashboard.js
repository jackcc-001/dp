'use strict'
const fs = require('node:fs')
const path = require('node:path')

function validAdminPath(value) {
  return typeof value==='string' && /^[a-f0-9]{32}$/.test(value)
}

// 只读取明确列出的后台资源。后台源文件不放进公开静态目录。
const assets = new Map([
  ['index.html','text/html'],
  ['panel.css','text/css'],
  ['panel.js','text/javascript']
])
function serveAsset(req,res,file,entry) {
  if (!['GET','HEAD'].includes(req.method) || !assets.has(file)) return false
  let content = fs.readFileSync(path.join(process.cwd(),'dashboard',file),'utf8')
  if (file==='index.html') {
    // 同时兼容入口末尾有、无斜杠，避免把地址写进源码。
    content = content.replaceAll('="./','="/'+entry+'/')
  }
  res.setHeader('Content-Type',assets.get(file)+'; charset=utf-8')
  res.statusCode = 200
  res.end(req.method==='HEAD' ? undefined : content)
  return true
}

module.exports = {validAdminPath,serveAsset}
