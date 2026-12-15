'use strict'

// 统一按 UTC 比较，输出只含常用城市当地的日期和分钟。不会把行程对象传进卡片。
const Availability=(book=>{
 const minute=60000
 const dateKey=stamp=>new Date(stamp).toISOString().slice(0,10)
 const byStart=(a,b)=>a.date.localeCompare(b.date)||a.start-b.start
 const maxSlots=14
 function datesFor(region,period,now){
  const local=book.wall(region,now)
  const offset=period==='next'?7-(local.getUTCDay()+6)%7:0
  return Array.from({length:7},(_,i)=>dateKey(local.getTime()+(i+offset)*864e5))
 }

 function busyTimes(entries,dates,buffer){
  const days=dates.map(date=>Date.parse(date))
  const from=Math.min(...days)-3*864e5,to=Math.max(...days)+3*864e5
  const busy=[]
  for(const entry of entries){
   if(entry.cancelled)continue
   const stamp=Date.parse(entry.date)
   if(stamp<from||stamp>to)continue
   const start=book.instant(entry.date,Math.max(0,entry.start-(entry.buffer||0)),entry.region)
   const end=book.instant(entry.date,entry.end+(entry.extras||[]).reduce((n,line)=>n+line.minutes,0),entry.region)
   if(Number.isFinite(start)&&Number.isFinite(end)&&end>start){
    busy.push([start-buffer*minute,end+buffer*minute])
   }else{
    // 旧备份里的时间落在夏令时跳过的区间时，保守避开那一天。
    busy.push([book.instant(entry.date,0,entry.region)-buffer*minute,
     book.instant(dateKey(stamp+864e5),0,entry.region)+buffer*minute])
   }
  }
  return busy.sort((a,b)=>a[0]-b[0])
 }

 function suggest({region,defaults},entries,period,now=Date.now()){
  const dates=period==='recent'||period==='next'?datesFor(region,period,now):[period]
  const busy=busyTimes(entries,dates,defaults.buffer)
  const result=[]
  for(const date of dates){
   let from=book.instant(date,defaults.start,region)
   const until=book.instant(date,defaults.end,region)
   if(!Number.isFinite(from)||!Number.isFinite(until)||until<=now)continue
   if(from<now){
    // 今天已开始营业时，从当地下一个整刻钟起列出，不推荐已经过去的时间。
    const local=book.wall(region,now)
    const current=local.getUTCHours()*60+local.getUTCMinutes()+(now%minute!==0?1:0)
    from=book.instant(date,Math.ceil(current/15)*15,region)
    if(!Number.isFinite(from))continue
   }
   const localMinutes=stamp=>{
    const d=book.wall(region,stamp)
    return d.getUTCHours()*60+d.getUTCMinutes()
   }
   function keep(stop){
    if(stop-from<defaults.minMinutes*minute||from<now||stop<=from)return
    const start=localMinutes(from),end=localMinutes(stop)
    // 夏令时回拨可能有两个相同钟点，只保留能按当地时间精确还原的边界。
    if(end-start>=defaults.minMinutes&&book.instant(date,start,region)===from&&book.instant(date,end,region)===stop){
     result.push({date,start,end})
    }
   }
   for(const [start,end] of busy){
    if(start>=until||from>=until)break
    if(end<=from)continue
    keep(start)
    from=Math.max(end,from)
   }
   keep(until)
  }
  return result
 }

 function check({region,defaults},entries,slots,now=Date.now()){
  if(!slots.length)return '请至少选一个想分享的空档。'
  if(slots.length>maxSlots)return '一次最多选择 '+maxSlots+' 个时段，更多空档可以分开发。'
  if(slots.some(s=>!/^\d{4}-\d\d-\d\d$/.test(s.date)||!Number.isFinite(Date.parse(s.date))||dateKey(s.date)!==s.date))return '请核对所选日期。'
  const busy=busyTimes(entries,slots.map(s=>s.date),defaults.buffer)
  let previous=0
  for(const {date,start,end} of [...slots].sort(byStart)){
   if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>=1440||start>=end)return '请核对开始和结束时间，每段都需在同一天内。'
   const from=book.instant(date,start,region),until=book.instant(date,end,region)
   if(!Number.isFinite(from)||!Number.isFinite(until)||from>=until)return '所选时间在当地不存在，请核对夏令时。'
   if(from<now)return '有时段已开始，请重新选择还没开始的时间。'
   if(from<previous)return '所选的时段有重叠，保留其中一个或调整时间吧。'
   if(busy.some(([a,b])=>from<b&&until>a))return date+' 所选时段与已有安排或预留时间冲突，请调整后再试。'
   previous=until
  }
  return ''
 }

 function reply({city,zone},windows,quote){
  const local=zone==='Asia/Tokyo'?'日本时间':city+'当地时间'
  return [
   '你好呀，我在'+city+'做地陪。'+(quote||''),
   '这些时段还可以约（'+local+'）',
   ...windows.map(s=>s.date+'  '+s.start+' – '+s.end),
   '',
   '你比较方便哪天？告诉我大概几个人、想去哪儿，我们一起商量路线～'
  ].join('\n')
 }
 return {suggest,check,reply,maxSlots,byStart}
})(typeof module!=='undefined'?require('./book'):Book)
if(typeof module!=='undefined')module.exports=Availability
