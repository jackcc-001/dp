'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const Book=require('../public/book')
const {services,styles,intros,matchedIntro,limit,parts,toggle,titleLines,wrap}=require('../public/card-options')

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

test('12 种性格和爱好模板独立匹配，手改后保留原有个人信息格式',()=>{
 assert.equal(styles.length,12)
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
