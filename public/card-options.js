'use strict'

const CardOptions=(()=>{
 const services=['城市散步','购物陪同','拍照陪同','美食探店','亲子出游','长辈陪同',
  '动漫巡礼','日语翻译','机场接站','陪诊就医','行程规划','租房看房']
 // 全部是主动选择的写法示例。身份、年数、性别等不根据账号或城市猜测。
 const intros={
  在读本科:'女生，在东京读大二，来日本 3 年了。ENFJ，喜欢拍照，性格随和，边走边聊很自在。',
  在读硕士:'在大阪读研一，来日本两年了。平时在梅田附近活动，爱逛展、看建筑，慢热又细心。',
  在日工作:'在东京工作，在日 5 年，周末比较有空。喜欢街拍，熟悉涩谷和代官山一带。',
  长期定居:'住在京都第 8 年，平时常骑车逛小巷。性格温和，熟悉河原町周边的小店和休息点。',
  自由职业:'自由职业者，住横滨，在日 6 年。工作日也能安排时间，喜欢散步和胶片摄影。',
  简洁版:'常住东京，在日 3 年。日常用中日双语，随和好聊，喜欢拍照和找小店。',
  语言学校:'男生，在东京读语言学校，来日本 1 年。住在池袋附近，平时爱逛中古店，也喜欢动漫。',
  交换留学:'在京都交换留学，平时常去鸭川和出町柳。喜欢拍人像和风景，拍照时很有耐心。',
  打工度假:'目前在札幌打工度假，住了大半年。喜欢户外和咖啡，对市中心的街道挺熟悉。',
  带娃日常:'在东京生活 7 年，家里有小朋友。平时出门很留意电梯、母婴室和能歇脚的地方。',
  熟悉街区:'住在福冈第 4 年，常在博多和天神一带活动。爱吃拉面，出门喜欢提前查好店休日。',
  慢游日常:'常住大阪，在日 4 年。INFP，喜欢书店和公园，话不多，习惯按同行人的节奏慢慢走。'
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
 // 仅检查本次要公开的文字，不改动原始资料。识别常见写法，不能替代平台审核。
 function contactRisk(text){
  const value=String(text||'').normalize('NFKC').replace(/[\u200b-\u200d\ufeff]/g,'')
  if(/(?:https?|ftp):\s*\/|www\s*[.。]|[\p{L}\d-]\.(?:[a-z]{2,63}(?![a-z\d])|中国|公司|网络|网址)|[a-z\d-]。(?:cn|com|jp|net|org|app|io)\b|(?:\d{1,3}\.){3}\d{1,3}\b/iu.test(value))return '网址'
  if(/二维码|二維碼|扫码|掃碼|qr\s*(?:code|码|碼)/i.test(value))return '扫码提示'
  if(/微信(?:号|同号|联系|私聊)|加(?:我)?微信|weixin|wechat|(?:^|[^\w])(?:vx|wx)\s*[:：]/i.test(value))return '站外联系方式'
  return ''
 }
 function checkPublic(fields){
  for(const [label,value] of Object.entries(fields)){
   const risk=contactRisk(value)
   if(risk)return '「'+label+'」里可能有'+risk+'，请修改或隐藏后再生成。'
  }
  return ''
 }
 function offerText(defaults,options,formatMoney,formatDuration){
  const hourly=defaults.billing==='hourly'
  const amount=hourly?defaults.hourlyRate:defaults.price
  const price=options.showPrice&&amount!=null?
   (hourly?formatMoney(amount)+' / 小时':'一口价 '+formatMoney(amount)):''
  const minimum=options.showMinimum?formatDuration(defaults.minMinutes)+'起约':''
  return {quote:[price,minimum].filter(Boolean).join(' · '),terms:options.terms?.trim()||''}
 }
 return {intros,styles,services,matchedIntro,limit,parts,toggle,tripLimit,toggleTrip,tripKind,serviceHints,wrap,titleLines,checkPublic,contactRisk,offerText}
})()
if(typeof module!=='undefined')module.exports=CardOptions
