'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const Book=require('../public/book')
const {services,styles,intros,matchedIntro,limit,parts,toggle,titleLines,wrap,
 tripLimit,toggleTrip,tripKind,serviceHints}=require('../public/card-options')

test('可约卡保留自填服务和选择顺序，再点取消，空白与重复项目不计入',()=>{
 const mixed='  美术馆看展、城市散步，拍照陪同\n城市散步  '
 assert.deepEqual(parts(mixed),['美术馆看展','城市散步','拍照陪同'])
 assert.equal(toggle(mixed,'城市散步'),'美术馆看展 · 拍照陪同')
 assert.equal(toggle('亲子出游 · 购物陪同','拍照陪同'),'亲子出游 · 购物陪同 · 拍照陪同')
 assert.equal(toggle('拍照陪同','拍照陪同'),'')
 assert.deepEqual(parts('·  ，、 ,\n'),[])
 const all=services.reduce(toggle,'')
 assert.ok(all.length<=limit)
 assert.deepEqual(parts(all),services)
})

test('行程共用可约卡的服务选项，支持多选和自填，全部取消时按陪同保存',()=>{
 assert.equal(tripKind(''),'陪同')
 assert.equal(tripKind('  ·，  ','购物陪同'),'陪同')
 assert.equal(toggleTrip('陪同','日语翻译'),'日语翻译')
 const custom=toggleTrip('周末看展','机场接站')
 assert.equal(custom,'周末看展、机场接站')
 assert.equal(toggleTrip(custom,'机场接站'),'周末看展')
 assert.equal(tripKind('机场接站 · 日语翻译，机场接站'),'机场接站、日语翻译')
 const all=services.reduce(toggleTrip,'')
 assert.equal(tripLimit,80)
 assert.ok(all.length<=tripLimit)
 assert.deepEqual(parts(all),services)
 assert.equal(services.reduce(toggleTrip,all),'')
})

test('旧版、手填和多选服务可原样保存、重开并复用，仍遵守 80 字上限',()=>{
 const trip={id:'original',date:'2026-12-15',title:'旧记录',start:540,end:720,people:2,price:100,
  paid:0,extras:[],expenses:[],stops:[{title:'车站'}]}
 const book=kind=>({...Book.blank(),trips:[{...trip,kind}]})
 for(const original of ['陪同','旅拍陪同','商务陪同','  看展，逛街 · 拍照  ','自'.repeat(80),services.reduce(toggleTrip,'')]){
  const data=Book.read(book(original))
  const current=data.trips[0]
  current.kind=tripKind(original==='陪同'?'':current.kind.trim(),current.kind)
  const reopened=Book.read(JSON.parse(JSON.stringify(data)))
  assert.equal(reopened.trips[0].kind,original)
  assert.equal(Book.tripDraft(reopened,reopened.trips[0]).kind,original)
 }
 assert.throws(()=>Book.read(book('自'.repeat(81))))
})

test('待办和道别提示识别新旧服务名称，多选时取首个可识别项，不拼入手写内容',()=>{
 for(const kind of services)assert.notDeepEqual(serviceHints(kind),serviceHints('陪同'))
 assert.deepEqual(serviceHints('陪诊'),serviceHints('陪诊就医'))
 assert.deepEqual(serviceHints('翻译陪同'),serviceHints('日语翻译'))
 assert.equal(serviceHints('旅拍陪同').finish,serviceHints('拍照陪同').finish)
 assert.deepEqual(serviceHints('手写类型、机场接站、购物陪同'),serviceHints('机场接站'))
 assert.deepEqual(serviceHints('constructor、<b>自定义</b>'),serviceHints('陪同'))
})

test('服务标签与自我介绍分开，改名不覆盖原有的手写服务和旧介绍',()=>{
 assert.equal(services.length,12)
 for(const item of ['日语翻译','陪诊就医','机场接站','租房看房'])assert.ok(services.includes(item))
 for(const item of ['交通引导','日语沟通','咖啡巡店','商务陪同'])assert.ok(!services.includes(item))
 assert.ok(services.every(item=>!styles.includes(item)))
 assert.equal(toggle('交通引导 · 日语沟通','陪诊就医'),'交通引导 · 日语沟通 · 陪诊就医')
 const old=Book.blank()
 old.profile.about='第一次坐电车，最容易在大站里绕路。我可以陪你走一遍售票、进站和换乘，顺手标出回程的入口。'
 assert.deepEqual(matchedIntro(old.profile.about),[])
 assert.deepEqual(Book.read(JSON.parse(JSON.stringify(old))).profile,old.profile)
})

test('12 种关于我示例涵盖学生、工作和定居，手改后保留原有个人信息格式',()=>{
 assert.equal(styles.length,12)
 assert.match(intros.在读本科,/女生.*东京.*大二.*3 年.*ENFJ.*拍照.*随和/)
 assert.ok(intros.在日工作&&intros.长期定居)
 for(const style of styles){
  const text=intros[style]
  assert.ok(text.length>0&&text.length<=86)
  assert.deepEqual(matchedIntro(text),[style])
  const profile={name:'散步小记',about:text+' 周末见。'}
  assert.deepEqual(matchedIntro(profile.about),[])
  const db=Book.blank()
  db.profile=profile
  assert.deepEqual(Book.read(JSON.parse(JSON.stringify(db))).profile,profile)
 }
})

test('卡片的多项服务分行不拆词，四项排成两行，所有选项都能完整展示',()=>{
 const measure=text=>text.replace(/[ ·]/g,'').length
 const layout=items=>titleLines(items.join(' · '),12,measure)
 assert.deepEqual(layout(services.slice(0,2)),['城市散步 · 购物陪同'])
 assert.deepEqual(layout(services.slice(0,4)),['城市散步 · 购物陪同','拍照陪同 · 美食探店'])
 assert.deepEqual(layout(services).flatMap(parts),services)
 for(const row of layout(services)){
  assert.ok(measure(row)<=12)
  assert.doesNotMatch(row,/^·|·$/)
 }
})

test('自我介绍换行不落下孤立的句号，保留全部标点',()=>{
 for(const text of [...Object.values(intros),'我'.repeat(46)+'。','你'.repeat(23)+'，这里很适合慢慢走。']){
  const lines=wrap(text,23,s=>s.length)
  assert.equal(lines.join(''),text)
  assert.ok(lines.at(-1).length>=4)
  assert.ok(lines.every(s=>s.length<=23&&!/^[，。！？；、]/.test(s)))
 }
})

test('长服务名与旧版介绍保留全部字，包括组合表情和空行',()=>{
 const length=text=>Array.from(new Intl.Segmenter().segment(text)).length
 const name='周末一起看展览🎨🧑‍🎨'
 const rows=titleLines('城市散步 · '+name+' · 日语沟通',4,length)
 assert.deepEqual(rows,['城市散步','周末一起','看展览🎨','🧑‍🎨','日语沟通'])
 assert.deepEqual(wrap('',4,length),[''])
 const about=name.repeat(25)
 assert.equal(wrap(about,23,length).join(''),about)
})
