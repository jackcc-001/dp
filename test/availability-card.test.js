'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {themes,draw}=require('../public/availability-card')
const {services,contactRisk}=require('../public/card-options')

const japan=themes('Asia/Tokyo')
const basic={city:'东京',local:'日本时间',kind:'城市散步 · 拍照陪同',
 windows:[{date:'2027年12月18日  周六',start:'10:00',end:'17:00'}]}
const background={naturalWidth:1672,naturalHeight:941}
// 记录实际绘制的位置，在没有浏览器或本机字体的测试环境也可检查排版。
function render(theme,values={},image=background,scale){
 const labels=[],images=[]
 const ctx={
  save(){},restore(){},beginPath(){},closePath(){},rect(){},roundRect(){},arc(){},clip(){},
  fill(){},stroke(){},fillRect(){},moveTo(){},lineTo(){},setLineDash(){},bezierCurveTo(){},quadraticCurveTo(){},
  createLinearGradient:()=>({addColorStop(){}}),
  scale(x,y){this.scaleY=y},
  drawImage(...args){images.push(args)},
  measureText(t){
   const size=parseInt(this.font.match(/\d+px/)[0])
   return {width:[...t].reduce((w,c)=>w+size*(c.charCodeAt(0)>127?1:.55),0)}
  },
  fillText(t,x,y,max){
   const width=Math.min(max,this.measureText(t).width)
   const start=x-({center:.5,right:1,left:0}[this.textAlign]*width)
   assert.ok(start>=0&&start+width<=1080,t)
   assert.ok(y>0&&y*this.scaleY<canvas.height,t)
   labels.push({t,y,size:parseInt(this.font.match(/\d+px/)[0])})
  }
 }
 const canvas={getContext:()=>ctx}
 draw(canvas,theme,image,{...basic,...values},scale)
 const last=labels.at(-1)
 assert.equal(last.t,'带路手帖')
 assert.ok(last.size<=30)
 assert.equal(labels.filter(s=>s.t===last.t).length,1)
 assert.ok(last.y-Math.max(...labels.slice(0,-1).map(s=>s.y))>=60)
 return {canvas,images,strings:labels.map(item=>item.t)}
}

test('四种风景和旧背景均导出 3∶4 高清图，塔尖完整，品牌仅在底部出现一次',()=>{
 assert.deepEqual(japan.map(t=>t.label),['富士山','东京塔','东京街景','樱花','银座'])
 assert.equal(japan.at(-1).src,'ginza.webp')
 for(const theme of japan){
  const {canvas,images,strings}=render(theme,{deposit:2800,privateNote:'私人信息',trips:[{title:'不公开'}]})
  assert.deepEqual([canvas.width,canvas.height],[1620,2160])
  assert.equal(images.length,1)
  if(theme.id==='tower')assert.equal(Math.abs(images[0][2]),0)
  for(const t of ['东京','12月18日','2027年   周六','10:00 – 17:00','日本时间',basic.kind])assert.ok(strings.includes(t),t)
  assert.equal(contactRisk(strings.join(' ')),'')
  assert.doesNotMatch(strings.join(' '),/私人信息|不公开|2800|预约说明|关于我/)
 }
})

test('其他时区默认保留湖畔，缺图和回退到 1080 宽时仍有完整的当地时间与起约时长',()=>{
 const theme=themes('Asia/Shanghai')[0]
 assert.equal(theme.src,'walk.webp')
 const {canvas,strings,images}=render(theme,{city:'上海',local:'上海当地时间',quote:'3 小时起约'},null,1)
 assert.equal(images.length,0)
 assert.deepEqual([canvas.width,canvas.height],[1080,1440])
 assert.ok(strings.includes('上海当地时间'))
 assert.ok(strings.includes('3 小时起约'))
 assert.doesNotMatch(strings.join(' '),/日本时间|东京|TOKYO|公开报价/)
})

test('跨年多时段、全部服务、旧版长昵称与介绍自动加长，不丢最后一行和预约说明',()=>{
 const windows=Array.from({length:14},(_,i)=>({date:i===0?'2026年12月31日  周四':'2027年1月'+i+'日  周五',start:'09:30',end:'17:00'}))
 const name='名'.repeat(60),about='介'.repeat(499)+'绍',terms='说'.repeat(79)+'明'
 const {canvas,strings}=render(japan[2],{kind:services.join(' · '),windows,name,about,quote:'100 元 / 小时 · 3 小时起约',terms})
 assert.ok(canvas.height>2160&&canvas.height<=4096)
 assert.equal(strings.filter(s=>s==='09:30 – 17:00').length,14)
 for(const slot of windows)assert.ok(strings.includes(slot.date))
 const all=strings.join('')
 for(const t of [...services,name,about,terms,'100 元 / 小时 · 3 小时起约'])assert.ok(all.includes(t),t)
})

test('大量手动换行不会让画布变成不可读的细条，也不会改写原介绍',()=>{
 const values={about:('春\n').repeat(249)+'天',city:'城'.repeat(32)}
 const {canvas,strings}=render(japan[3],values)
 assert.ok(canvas.width>=1080)
 assert.ok(strings.join('').replaceAll(' ','').includes('春'.repeat(249)+'天'))
 assert.equal(values.about.split('\n').length,250)
})
