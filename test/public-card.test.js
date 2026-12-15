'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const Book=require('../public/book')
const Card=require('../public/card-options')
const common={city:'东京',zone:'Asia/Tokyo',date:'2027年1月3日 周日',start:'09:00',end:'15:00',name:'阿澄',about:Card.intros.在读本科,kind:'拍照陪同 · 日语翻译'}

test('公开设置只保留服务、预约说明和两个独立开关，不存金额、定金或客人资料',()=>{
 const read=offer=>Book.read({...Book.blank(),profile:{name:'原昵称',about:'原介绍',offer}}).profile
 const offer={kind:'城市散步 · 日语翻译',terms:'提前一天约',showPrice:true,showMinimum:true}
 assert.deepEqual(read({...offer,deposit:200,price:450,privateNote:'私人信息'}).offer,offer)
 assert.deepEqual(read({kind:' ',showPrice:false,showMinimum:false}),{name:'原昵称',about:'原介绍'})
 assert.deepEqual(read(undefined),{name:'原昵称',about:'原介绍'})
 for(const invalid of [null,[],{showPrice:'true'},{showMinimum:1},{terms:'字'.repeat(81)},{kind:'字'.repeat(87)}])assert.throws(()=>read(invalid))
})

test('报价和起约时长需各自选中。小时、固定、未报价及零元保留原义',()=>{
 const defaults={...Book.workDefaults('CNY'),hourlyRate:100,deposit:855}
 const offer=(options,settings=defaults)=>Card.offerText(settings,options,n=>n+' 元人民币',n=>n/60+' 小时')
 assert.deepEqual(offer({}),{quote:'',terms:''})
 assert.equal(offer({showMinimum:true}).quote,'3 小时起约')
 assert.equal(offer({showMinimum:true},{...defaults,minMinutes:120}).quote,'2 小时起约')
 assert.equal(offer({showPrice:true}).quote,'100 元人民币 / 小时')
 assert.equal(offer({showPrice:true},{...defaults,hourlyRate:null}).quote,'')
 assert.equal(offer({showPrice:true},{...defaults,hourlyRate:0}).quote,'0 元人民币 / 小时')
 assert.equal(offer({showPrice:true},{...defaults,billing:'fixed',price:450}).quote,'一口价 450 元人民币')
 const info=offer({showPrice:true,showMinimum:true,terms:'  提前一天约  '})
 const {red,moments}=Book.captions({...common,...info,deposit:855,note:'未公开'})
 for(const text of [red,moments]){
  assert.match(text,/100 元人民币 \/ 小时 · 3 小时起约/)
  assert.match(text,/提前一天约/)
  assert.ok(text.includes(common.kind))
  assert.doesNotMatch(text,/855|未公开|微信|扫码|二维码|http/)
 }
 assert.match(red,/关于我｜我是阿澄/)
 assert.doesNotMatch(moments,/阿澄|ENFJ|#/)
 assert.doesNotMatch(Book.captions(common).red,/小时起约|人民币|预约说明|定金/)
})

test('公开字段和编辑后的常见网址、扫码引导会被识别，原资料保持不变',()=>{
 for(const text of ['https://example.com/abc','wWw.EXAMPLE.cn','abc.example.jp','看下ｅｘａｍｐｌｅ．ｃｏｍ','我的例子.中国','test@example.com','扫码加我','二维码','ＱＲ Code','加微信','VX: abc']){
  assert.ok(Card.contactRisk(text),text)
  assert.match(Card.checkPublic({服务:'散步',关于我:text}),/关于我/)
 }
 assert.equal(Card.checkPublic({关于我:undefined,公开昵称:false,预约说明:'3 人内，提前 1 天约。交通费另算。'}),'')
 for(const text of ['100.50 元人民币 / 小时','喜欢拍照。ENFJ，来日本 3 年了','东京 · 城市散步','2027.01.03 09:30 – 12:30'])assert.equal(Card.contactRisk(text),'')
})

test('所有预设城市、服务、示例和单多时段的两种默认配文都没有链接、二维码或站外引导',()=>{
 const windows=[common,{date:'2027年1月6日 周三',start:'13:00',end:'15:00'}]
 for(const region of Book.places)for(const kind of Card.services)for(const about of ['',...Object.values(Card.intros)])for(const slots of [[common],windows]){
  const {red,moments}=Book.captions({...common,...region,kind,about,windows:slots})
  assert.equal(Card.contactRisk(red+moments),'')
  assert.doesNotMatch(red+moments,/微信|二维码|扫码|https?:|www\.|带路手帖|hellosayit|vercel\.app/i)
 }
})
