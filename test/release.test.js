'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {tmpdir} = require('node:os')
const {releaseFiles,writeRelease} = require('../scripts/release')
const {start} = require('../scripts/dev')
const config = require('../vercel.json')
const cardImages = ['fuji','tower','street','sakura'].flatMap(scene=>[`card-${scene}.webp`,`card-${scene}-sm.webp`])

function sample(t) {
  const temp = fs.mkdtempDisposableSync(path.join(tmpdir(),'walkbook-release-'))
  t.after(()=>temp.remove())
  const root = temp.path
  const dir = path.join(root,'public')
  fs.mkdirSync(dir)
  fs.writeFileSync(path.join(root,'package.json'),JSON.stringify({version:'3.4.3'}))
  fs.writeFileSync(path.join(dir,'index.html'),`<html lang="zh-CN" data-server="1">
    <link rel="manifest" href="/manifest.webmanifest"><link rel="stylesheet" href="style.css?v=342">
    <script src="/updates.js"></script><script src="app.js?v=342"></script></html>`)
  fs.writeFileSync(path.join(dir,'manifest.webmanifest'),JSON.stringify({id:'/',icons:[{src:'/icon-192.png'}]}))
  for (const file of ['app.js','updates.js','style.css','icon-192.png','walk.webp','ginza.webp',...cardImages]) {
    fs.writeFileSync(path.join(dir,file),file)
  }
  return root
}

test('产物和版本标记可重复生成，同号的前端改动也能识别',t=>{
  const root = sample(t)
  const source = name=>path.join(root,'public',name)
  const output = name=>fs.readFileSync(path.join(root,'dist',name),'utf8')
  const original = fs.readFileSync(source('index.html'),'utf8')
  writeRelease(root)
  const initial = JSON.parse(output('version.json'))
  assert.equal(initial.version,'3.4.3')
  assert.match(initial.build,/^[0-9a-f]{20}$/)
  const html = output('index.html')
  assert.ok(html.includes('data-version="3.4.3" data-build="'+initial.build+'"'))
  for (const url of ['/updates.js','style.css','app.js']) assert.ok(html.includes('"'+url+'?v='+initial.build+'"'))
  assert.equal(JSON.parse(output('manifest.webmanifest')).id,'/')
  assert.equal(output('icon-192.png'),'icon-192.png')
  assert.equal(output('walk.webp'),'walk.webp')
  for (const name of ['.env.local','backup.json','unused.js','card-draft.webp']) fs.writeFileSync(source(name),'excluded')
  writeRelease(root)
  assert.equal(output('index.html'),html)
  assert.deepEqual(JSON.parse(output('version.json')),initial)
  assert.deepEqual(fs.readdirSync(path.join(root,'dist')).sort(),[
    'app.js','ginza.webp','icon-192.png','index.html','manifest.webmanifest','style.css','updates.js','version.json','walk.webp',...cardImages
  ].sort())
  let previous = initial.build
  for (const file of ['app.js','style.css','updates.js','walk.webp',...cardImages]) {
    fs.appendFileSync(source(file),'changed')
    writeRelease(root)
    assert.equal(output(file),file+'changed')
    const next = JSON.parse(output('version.json'))
    assert.equal(next.version,initial.version)
    assert.notEqual(next.build,previous)
    assert.ok(output('index.html').includes('data-build="'+next.build+'"'))
    previous = next.build
  }
  assert.equal(fs.readFileSync(source('index.html'),'utf8'),original)
})

test('遇到本地已有文件或指向其他目录的链接时不覆盖、不复制',t=>{
  const root = sample(t)
  const dist = path.join(root,'dist')
  fs.mkdirSync(dist)
  fs.writeFileSync(path.join(dist,'index.html'),'keep')
  assert.throws(()=>writeRelease(root),/dist/)
  assert.equal(fs.readFileSync(path.join(dist,'index.html'),'utf8'),'keep')
  fs.symlinkSync(path.join(root,'package.json'),path.join(root,'public','link.js'))
  fs.appendFileSync(path.join(root,'public','index.html'),'<script src="link.js"></script>')
  assert.throws(()=>releaseFiles(root),/普通文件/)
})

test('本机 GET 和 HEAD 与发布产物一致，页面和版本信息均不缓存',async t=>{
  const {origin,close} = await start({port:0})
  t.after(close)
  const files = releaseFiles()
  assert.equal(config.outputDirectory,'dist')
  assert.equal(JSON.parse(files.get('version.json')).version,require('../package.json').version)
  assert.equal(JSON.parse(files.get('manifest.webmanifest')).id,'/')
  for (const name of cardImages) {
    assert.ok(!files.get('index.html').includes(name),'首页无需预载 '+name)
    const response = await fetch(origin+'/'+name)
    assert.equal(response.status,200)
    assert.equal(response.headers.get('content-type'),'image/webp')
    const image = Buffer.from(await response.arrayBuffer())
    assert.equal(image.toString('ascii',8,12),'WEBP')
    assert.deepEqual(image,files.get(name))
  }
  for (const url of ['/','/index.html','/version.json']) {
    const rule = config.headers.find(rule=>rule.source===url)
    assert.ok(rule.headers.some(({key,value})=>key==='Cache-Control' && value==='no-store'))
    for (const method of ['GET','HEAD']) {
      const res = await fetch(origin+url+'?check=1',{method})
      assert.equal(res.status,200)
      assert.equal(res.headers.get('cache-control'),'no-store')
      assert.ok(res.headers.has('content-security-policy'))
      assert.match(res.headers.get('content-type'),url==='/version.json' ? /^application\/json/ : /^text\/html/)
      assert.equal(await res.text(),method==='HEAD' ? '' : files.get(url==='/' ? 'index.html' : url.slice(1)))
    }
  }
  assert.equal((await fetch(origin+'/version.json',{method:'POST'})).status,404)
  assert.equal((await fetch(origin+'/package.json')).status,404)
})
