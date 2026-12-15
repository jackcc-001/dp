'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const Book=require('../public/book')
const {services,intros,matchedIntro,limit,parts,toggle,titleLines,wrap}=require('../public/card-options')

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

test('每项服务有一份可直接保存的介绍，手改后保留原有个人信息格式',()=>{
 assert.equal(services.length,12)
 for(const service of services){
  const text=intros[service]
  assert.ok(text.length>0&&text.length<=86)
  assert.deepEqual(matchedIntro(text),[service])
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

test('长服务名与旧版介绍保留全部字，包括组合表情和空行',()=>{
 const length=text=>Array.from(new Intl.Segmenter().segment(text)).length
 const name='周末一起看展览🎨🧑‍🎨'
 const rows=titleLines('城市散步 · '+name+' · 日语沟通',4,length)
 assert.deepEqual(rows,['城市散步','周末一起','看展览🎨','🧑‍🎨','日语沟通'])
 assert.deepEqual(wrap('',4,length),[''])
 const about=name.repeat(25)
 assert.equal(wrap(about,23,length).join(''),about)
})
