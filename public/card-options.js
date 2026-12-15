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
 const limit=86
 const parts=text=>[...new Set(text.split(/[·、，,\n]+/).map(s=>s.trim()).filter(Boolean))]
 function toggle(text,service){
  const items=parts(text)
  return (items.includes(service)?items.filter(item=>item!==service):[...items,service]).join(' · ')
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
 return {intros,styles,services,matchedIntro,limit,parts,toggle,wrap,titleLines}
})()
if(typeof module!=='undefined')module.exports=CardOptions
