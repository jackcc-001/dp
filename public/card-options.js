'use strict'

const CardOptions=(()=>{
 const services=['城市散步','购物陪同','拍照陪同','美食探店','亲子出游','长辈陪同',
  '动漫巡礼','日语翻译','机场接站','陪诊就医','行程规划','租房看房']
 const intros={
  慢热随和:'我有点慢热，熟了以后话就多了。平时喜欢听播客、逛旧书店，和人相处最喜欢的状态是聊得来，也能安静地待着。',
  开朗健谈:'我很爱聊天，尤其爱听大家讲家乡的事。最近在学做各地的家常菜，拿手菜还在练习中。',
  细心有序:'我喜欢列清单，也喜欢记手帐。一张车票、一枚印章，就能让我想起旅行里的一整天。',
  自在随性:'我很容易被小事逗开心。赶上一场好看的晚霞，或在陌生的街角听到喜欢的歌，都会觉得今天出门真值。',
  喜欢摄影:'我的相册里有很多街角、车窗和树影。最喜欢抓拍人笑起来、风刚好吹过来的那一瞬间。',
  喜欢猫狗:'我是那种遇到小狗会忍不住回头看的人。手机里存了不少邻居家猫咪的照片，还偷偷给它们起了名字。',
  书影音迷:'休息日常泡在书店和电影院。看完喜欢的电影，我会把片尾曲加进歌单，回家路上再听一遍。',
  户外派:'我喜欢早起、爬山和看海。天气好的周末，带上饭团和一壶茶，找块能晒太阳的草地坐一会儿就很满足。',
  音乐现场:'平时耳机不离身，周末喜欢听现场。每次去一个新地方，都会挑一首歌，后来一听就能想起当时的街景。',
  手工控:'最近迷上了做拼贴。包装纸、车票和小票都舍不得扔，攒一攒就能做成一张独一份的明信片。',
  动漫同好:'我会为了喜欢的角色重看整部动画。喜欢逛二手店淘周边，也很爱和同好交换冷门番推荐。',
  爱下厨:'我喜欢逛超市、研究当季食材，也会为了试个新菜谱折腾一下午。最开心的是朋友吃完主动问我怎么做。'
 }
 const styles=Object.keys(intros)
 const matchedIntro=text=>styles.filter(style=>intros[style]===text)
 const limit=86,tripLimit=80
 const parts=text=>[...new Set(text.split(/[·、，,\n]+/).map(s=>s.trim()).filter(Boolean))]
 function toggled(text,service){
  const items=parts(text)
  return items.includes(service)?items.filter(item=>item!==service):[...items,service]
 }
 const toggle=(text,service)=>toggled(text,service).join(' · ')
 // 行程沿用旧版单个字符串。用顿号分隔，全选也能放进 80 字以内。
 const toggleTrip=(text,service)=>toggled(text.trim()==='陪同'?'':text,service).join('、')
 function tripKind(text,initial='陪同'){
  // 只改行程时间等信息时保留旧服务原文，包括旧名称、分隔符及手写内容。
  if(text===initial.replace(/\r\n?/g,'\n').trim())return initial
  return parts(text).join('、')||'陪同'
 }

 const hints=new Map([
  ['城市散步',['帮客人记下喜欢的小店','看看大家随身的东西都带齐了没，顺路指一指回去的车站。']],
  ['购物陪同',['帮忙留意客人想买的东西','离店前看看购物袋、小票和寄存柜的东西有没有拿齐。']],
  ['拍照陪同',['把约好的合照发给客人','可以一起看几张照片，确认喜欢的风格和约好的返图日期。']],
  ['美食探店',['确认餐厅是否需要预约','可以把今天喜欢的店名留给客人，方便下次再来。']],
  ['亲子出游',['找个能停推车的休息点','提醒家长看看玩具、水杯和随身物品有没有收好。']],
  ['长辈陪同',['确认回程车站的电梯位置','一起确认回程路线，指一指好走的车站入口。']],
  ['动漫巡礼',['记下客人想打卡的场景','看看想去的取景地还有没有遗漏，确认周边都带齐了。']],
  ['日语翻译',['整理约好的后续事项','把双方确认好的时间、地点和后续事项写给客人。']],
  ['机场接站',['核对航站楼和接站出口','提醒客人清点行李和随身物品，确认接下来在哪儿乘车。']],
  ['陪诊就医',['确认报到地点和集合时间','一起核对资料是否带齐，确认对方知道下次预约的时间和地点。']],
  ['行程规划',['确认明天首站的营业时间','和客人核对下一段行程的时间和地点。']],
  ['租房看房',['确认下一处看房时间','核对看过的房源和约好的后续时间，提醒客人收好资料。']],
  ['接送陪同',['核对接送地点','提醒客人看看手机、证件和行李有没有落在车里。']],
  ['日语陪同',['整理约好的后续事项','确认客人拿好了材料，记清下一次预约的时间和地点。']],
  ['旅拍陪同',['周五前发精修照片','可以一起看几张照片，确认喜欢的风格和约好的返图日期。']]
 ])
 hints.set('翻译陪同',hints.get('日语翻译'))
 hints.set('陪诊',hints.get('陪诊就医'))
 function serviceHints(kind){
  const first=parts(kind).find(item=>hints.has(item))
  const [task,finish]=hints.get(first)||['帮忙留意客人想买的东西','确认随身物品带齐，顺手指一下回去的方向。']
  return {task,finish}
 }

 // 保持每项服务完整，长的自填内容按可见字符换行。
 function wrap(text,width,measure){
  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter():null
  const chars=segmenter?Array.from(segmenter.segment(text),item=>item.segment):Array.from(text)
  const lines=[]
  for(let start=0;start<chars.length;){
   let end=start+1
   while(end<chars.length&&measure(chars.slice(start,end+1).join(''))<=width)end++
   if(end<chars.length){
    // 末行只剩一两个字时，向上行借几个字，避免句号或右括号落在行首。
    if(end-start>8&&chars.length-end<4)end=chars.length-4
    while(end>start+1&&(/[，。！？：；、…）》」】”]/.test(chars[end])||/[（《「【“]/.test(chars[end-1])))end--
   }
   lines.push(chars.slice(start,end).join(''))
   start=end
  }
  return lines.length?lines:['']
 }
 function titleLines(text,width,measure){
  const items=parts(text)
  const perLine=items.length===4?2:3
  const lines=[]
  let row=[]
  for(const item of items){
   if(row.length&&(row.length===perLine||measure([...row,item].join(' · '))>width)){
    lines.push(row.join(' · '))
    row=[]
   }
   if(measure(item)>width)lines.push(...wrap(item,width,measure))
   else row.push(item)
  }
  if(row.length)lines.push(row.join(' · '))
  return lines
 }
 return {intros,styles,services,matchedIntro,limit,parts,toggle,tripLimit,toggleTrip,tripKind,serviceHints,wrap,titleLines}
})()
if(typeof module!=='undefined')module.exports=CardOptions
