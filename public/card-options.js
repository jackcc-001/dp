'use strict'

const CardOptions=(()=>{
 const intros={
  城市散步:'喜欢钻进小街小巷，逛菜市场、旧书店和路边小铺。路上碰到感兴趣的地方，我们就停下来看看。',
  购物陪同:'把你的购物清单发给我吧。我会按街区把店串起来，陪你找款式、问尺码，中途也能找家店歇歇脚。',
  拍照陪同:'一个人旅行也想留下几张自己的照片？散步时我可以帮你用手机拍，边走边聊，拍到喜欢的再出发。',
  美食探店:'我喜欢从当地人的早餐店开始逛一座城。告诉我爱吃的口味和忌口，我们一起挑几家顺路的小店。',
  亲子出游:'带娃出门，行程可以松一点。我会留意推车好走的路、能放电的小公园，也给午睡和加餐留出时间。',
  长辈陪同:'陪爸妈出门，我会先找好有电梯的出口，尽量少换车。沿途留几个能坐下喝茶、慢慢看风景的地方。',
  动漫巡礼:'带上喜欢的动画截图，一起找找熟悉的街角和车站吧。我会把取景地和周边店串成一条顺路的散步路线。',
  日语沟通:'吃饭想问配料，逛店想找特定的款式，都可以告诉我。我能帮你用日语问清楚，再一起慢慢选。',
  咖啡巡店:'喜欢老喫茶店，也爱找街角的小烘焙坊。告诉我你平时喝什么，我们选一两家坐坐，再逛逛附近的小街。',
  交通引导:'第一次坐电车，最容易在大站里绕路。我可以陪你走一遍售票、进站和换乘，顺手标出回程的入口。',
  行程规划:'把收藏夹里最想去的几个点发给我。我会对照营业时间和路程排个顺序，给临时想逛的地方留点空。',
  商务陪同:'跑展会、拜访客户时，我可以陪你提前找好入口和会面点，算好两站之间的路程，留出交流和休息的时间。'
 }
 const services=Object.keys(intros)
 const matchedIntro=text=>services.filter(service=>intros[service]===text)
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
  const lines=['']
  for(const char of chars){
   if(lines.at(-1)&&measure(lines.at(-1)+char)>width)lines.push('')
   lines[lines.length-1]+=char
  }
  return lines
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
 return {intros,services,matchedIntro,limit,parts,toggle,wrap,titleLines}
})()
if(typeof module!=='undefined')module.exports=CardOptions
