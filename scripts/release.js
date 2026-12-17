'use strict'
const fs = require('node:fs')
const path = require('node:path')
const {createHash} = require('node:crypto')
const project = path.join(__dirname,'..')

// 只发布首页、它引用的资源、安装图标和制卡脚本动态读取的背景图。
function releaseFiles(root=project) {
  const {version} = JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'))
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('请检查 package.json 的版本号。')
  const source = path.join(root,'public')
  if (!fs.lstatSync(source).isDirectory()) throw Error('public 必须是独立目录。')
  const files = new Map()
  function include(url) {
    const name = url.replace(/^\//,'')
    if (!/^(?:index\.html|manifest\.webmanifest|[\w-]+\.(?:js|css|webp|png|svg))$/.test(name)) {
      throw Error('不支持的公开资源 '+url)
    }
    const file = path.join(source,name)
    if (!fs.lstatSync(file).isFile()) throw Error('公开资源必须是普通文件 '+name)
    if (!files.has(name)) files.set(name,fs.readFileSync(file))
    return files.get(name)
  }
  const html = include('index.html').toString()
  for (const [,url] of html.matchAll(/(?:src|href)="([^"?#]+)(?:\?[^"]*)?"/g)) include(url)
  for (const icon of JSON.parse(include('manifest.webmanifest')).icons) include(icon.src)
  include('walk.webp')
  include('ginza.webp')
  // 可约卡只在制卡时按需取图，原图和缩略图都参与构建标记。
  for (const scene of ['fuji','tower','street','sakura']) {
    include(`card-${scene}.webp`)
    include(`card-${scene}-sm.webp`)
  }

  // 对原始内容计算标记，同一版本的小修正也能被已经打开的页面识别。
  const hash = createHash('sha256').update(version)
  for (const name of [...files.keys()].sort()) {
    const data = files.get(name)
    hash.update('\0'+name+'\0'+data.length+'\0').update(data)
  }
  const build = hash.digest('hex').slice(0,20)
  files.set('index.html',html
    .replace(/<html\b([^>]*)>/,'<html$1 data-version="'+version+'" data-build="'+build+'">')
    .replace(/((?:src|href)="\/?[\w-]+\.(?:js|css))(?:\?[^"]*)?"/g,'$1?v='+build+'"'))
  files.set('version.json',JSON.stringify({version,build}))
  return files
}

function writeRelease(root=project) {
  const files = releaseFiles(root)
  const output = path.join(root,'dist')
  fs.mkdirSync(output,{recursive:true})
  if (!fs.lstatSync(output).isDirectory()) throw Error('dist 必须是独立目录。')
  // 只允许更新本项目的已有产物，不清空目录，也不跟随链接写入其他文件。
  const previous = fs.readdirSync(output)
  if (previous.length) {
    for (const name of previous) {
      const stat = fs.lstatSync(path.join(output,name))
      if (!files.has(name) || !stat.isFile() || stat.nlink!==1) throw Error('dist 含有其他文件，已停止构建。')
    }
    const marker = path.join(output,'version.json')
    const home = path.join(output,'index.html')
    const build = fs.existsSync(marker) && JSON.parse(fs.readFileSync(marker,'utf8')).build
    if (!/^[a-f0-9]{20}$/.test(build) || !fs.existsSync(home) || !fs.readFileSync(home,'utf8').includes('data-build="'+build+'"')) {
      throw Error('dist 缺少匹配的发布标记，已停止构建。')
    }
  }
  for (const [name,data] of files) fs.writeFileSync(path.join(output,name),data)
}

module.exports = {releaseFiles,writeRelease}
