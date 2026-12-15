'use strict'

const {test}=require('node:test')
const assert=require('node:assert/strict')
const Book=require('../public/book')
const Availability=require('../public/availability')
const morning=Date.parse('2026-12-15T00:00:00Z')
const date='2026-12-15'
const tokyo=Book.japan
const block=(start,end,buffer=0)=>({date,start,end,buffer,region:tokyo,title:'私人安排'})

test('新手帖默认三小时起约，差一分钟不推荐，旧手帖沿用已存时长',()=>{
 const db=Book.blank(),occupied=[block(779,900)]
 const suggest=book=>Availability.suggest(book,occupied,date,morning)
 assert.equal(db.defaults.minMinutes,180)
 assert.deepEqual(suggest(db),[{date,start:900,end:1080}])
 for(const minMinutes of [90,120,240]){
  const restored=Book.read({...db,defaults:{...db.defaults,minMinutes}})
  assert.equal(restored.defaults.minMinutes,minMinutes)
  assert.deepEqual(suggest(restored),minMinutes===240?[]:[{date,start:600,end:779},{date,start:900,end:1080}])
 }
})

test('未来七天含当地今天，跳过已经结束的时段，当天不足最短时长不提供',()=>{
 const db=Book.blank()
 const atLunch=Date.parse('2026-12-15T03:35:01Z')
 const slots=Availability.suggest(db,[],'recent',atLunch)
 assert.equal(slots.length,7)
 assert.deepEqual(slots[0],{date,start:765,end:1080})
 assert.equal(slots.at(-1).date,'2026-12-21')
 const later=Availability.suggest(db,[],'recent',Date.parse('2026-12-15T07:01:00Z'))
 assert.equal(later.length,6)
 assert.equal(later[0].date,'2026-12-16')
 assert.equal(Availability.suggest(db,[],'recent',Date.parse('2026-12-15T15:15:00Z'))[0].date,'2026-12-16')
})

test('下周取当地下一周的周一至周日，周日、周一与跨年均正确',()=>{
 const db=Book.blank()
 const days=iso=>Availability.suggest(db,[],'next',Date.parse(iso)).map(s=>s.date)
 assert.deepEqual(days('2026-12-27T14:59:00Z'),['2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02','2027-01-03'])
 assert.equal(days('2026-12-27T15:00:00Z')[0],'2027-01-04')
})

test('同时排除行程及延长、私人通勤、接单前后缓冲，只返回空闲时间',()=>{
 const db=Book.blank()
 Object.assign(db.defaults,{start:480,end:1200,minMinutes:60,buffer:30})
 const occupied=[block(1020,1110,60),{...block(630,720),extras:[{minutes:30,money:2000}]}]
 const slots=Availability.suggest(db,occupied,'recent',morning)
 assert.deepEqual(slots.slice(0,3),[
  {date,start:540,end:600},{date,start:780,end:930},{date,start:1140,end:1200}
 ])
 assert.deepEqual(Availability.suggest(db,occupied,date,morning),slots.slice(0,3))
 assert.equal(Availability.check(db,occupied,slots,morning),'')
 for(const [start,end] of [[600,630],[720,750],[750,770],[945,1010],[1100,1150]]){
  const err=Availability.check(db,occupied,[{date,start,end}],morning)
  assert.match(err,/冲突/)
  assert.doesNotMatch(err,/私人安排|2000/)
 }
})

test('跨时区、跨日期遮挡按实际时间计算，重叠的多条安排只扣一次',()=>{
 const db=Book.blank()
 const occupied=[
  {...block(1200,1320),date:'2026-12-14',region:{zone:'America/New_York'}},
  block(720,840),block(680,730),block(760,790)
 ]
 const slots=Availability.suggest(db,occupied,'recent',morning)
 assert.deepEqual(slots.filter(s=>s.date===date),[{date,start:840,end:1080}])
 assert.match(Availability.check(db,occupied,[{date,start:600,end:650}],morning),/冲突/)
 assert.equal(Availability.check(db,occupied,slots,morning),'')
})

test('自选时段保留单段和多段，提交或复制前重新校验过期、重叠与新冲突',()=>{
 const db=Book.blank(),slot={date,start:600,end:720}
 assert.match(Availability.check(db,[],[],morning),/至少/)
 assert.equal(Availability.check(db,[],[slot],morning),'')
 assert.equal(Availability.check(db,[],[{date,start:720,end:900},slot],morning),'')
 assert.match(Availability.check(db,[],[slot,slot],morning),/重叠/)
 assert.match(Availability.check(db,[],Array(15).fill(slot),morning),/最多/)
 assert.match(Availability.check(db,[],[slot],morning+3600001),/已开始/)
 assert.match(Availability.check(db,[block(675,690)],[slot],morning),/冲突/)
 assert.match(Availability.check(db,[],[{...slot,date:'2027-02-29'}],morning),/日期/)
 assert.match(Availability.check(db,[],[{...slot,start:NaN}],morning),/时间/)
 assert.match(Availability.check(db,[],[{...slot,start:720}],morning),/时间/)
 const ny=Book.blank({zone:'America/New_York',currency:'USD'})
 assert.match(Availability.check(ny,[],[{date:'2027-03-14',start:135,end:300}],morning),/夏令时/)
})

test('多时段分平台配文与档期回复只列指定时间，保留跨年年份，仅报价回复带金额',()=>{
 const windows=[
  {date:'2026年12月31日  周四',start:'12:30',end:'16:00',note:'私人安排'},
  {date:'2027年1月1日  周五',start:'13:00',end:'18:00',title:'私人地点'}
 ]
 const input={...tokyo,name:'公开昵称',about:'公开介绍',kind:'旅拍陪同',windows,deposit:9000,rate:350}
 const {red,moments}=Book.captions(input)
 const reply=Availability.reply(input,windows,'每小时 100 元人民币。')
 for(const text of [red,moments,reply]){
  assert.match(text,/2026年12月31日/)
  assert.match(text,/2027年1月1日/)
  assert.match(text,/12:30 – 16:00/)
  assert.match(text,/13:00 – 18:00/)
  assert.match(text,/日本时间/)
  assert.doesNotMatch(text,/私人|9000|350|undefined/)
 }
 assert.match(red,/旅行照/)
 assert.match(red,/公开介绍/)
 assert.doesNotMatch(moments,/公开|#/)
 assert.doesNotMatch(reply,/公开|#/)
 assert.match(reply,/100 元人民币/)
 const unknown=Availability.reply(Book.china,windows,'')
 assert.match(unknown,/上海当地时间/)
 assert.doesNotMatch(unknown,/日本时间|日元|人民币|时薪|定金/)
 assert.match(Book.captions({...input,windows:[windows[0]]}).red,/12月31日可约/)
})
