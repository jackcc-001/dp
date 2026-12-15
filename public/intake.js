'use strict'

const Intake=(book=>{
 // 只取确定的字段，不把聊天内容留在手帖里。年份不明且可能跨年时由本人选。
 function chat(value,today,selected=today){
  const text=value.normalize('NFKC'),dates=new Set(),times=new Set(),people=new Set()
  const year=Number(today.slice(0,4))
  for(const [,explicit,month,day] of text.matchAll(/(?:^|[^\d:])(?:(\d{4})[-年/])?(\d{1,2})[月/-](\d{1,2})(?![\d:])日?/g)){
   const suffix='-'+month.padStart(2,'0')+'-'+day.padStart(2,'0')
   const years=explicit?[explicit]:[year]
   if(!explicit&&year+suffix<today)years.unshift(year+1)
   if(!explicit&&selected.endsWith(suffix))years.unshift(selected.slice(0,4))
   for(const y of years){
    const date=y+suffix
    if(date.length===10&&Number(y)>0&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date)dates.add(date)
   }
  }
  // 消息头常含发送时间。优先认连续时段，避免把消息头和第一个时间配成一段。
  const clock='([01]?\\d|2[0-3]):([0-5]\\d)'
  const range=new RegExp('(?:^|[^\\d:])'+clock+'[ \\t]*[-~—–〜至到]+[ \\t]*'+clock+'(?![\\d:])','g')
  const ranges=[...text.matchAll(range)]
  for(const [,h,m,hh,mm] of ranges){
   const start=h.padStart(2,'0')+':'+m,end=hh.padStart(2,'0')+':'+mm
   if(end>start)times.add(start+'–'+end)
  }
  if(!ranges.length){
   const body=text.replace(/^[^\n:\r]+?[ \t]+(?:[01]?\d|2[0-3]):\d\d(?::\d\d)?[ \t]*(?=\r?\n)/gm,line=>
    /\d[月/-]\d|碰面|集合|开始|结束/.test(line)?line:'')
   const stamps=[...body.matchAll(new RegExp('(?:^|[^\\d:])'+clock+'(?![\\d:])','g'))].map(([,h,m])=>h.padStart(2,'0')+':'+m)
   if(stamps.length===1)times.add(stamps[0])
   else if(stamps.length===2&&stamps[0]<stamps[1])times.add(stamps.join('–'))
  }
  for(const [,n] of text.matchAll(/(?:^|\D)(\d{1,2})\s*(?:位|人)/g))if(+n>0&&+n<=30)people.add(+n)
  return {dates:[...dates],times:[...times],people:[...people]}
 }
 // 硬冲突仍由 checkHours 拦截。这里只比较安排之间还能留给路程的分钟数。
 function commute(entries,{date,start,end,region},buffer,id,extending=false){
  if(!buffer)return null
  const from=book.instant(date,start,region),until=book.instant(date,end,region)
  let before=Infinity,after=Infinity
  for(const row of entries){
   if(row.cancelled||(id&&row.id===id)||Math.abs(Date.parse(row.date)-Date.parse(date))>3*864e5)continue
   const left=book.instant(row.date,Math.max(0,row.start-(row.buffer||0)),row.region)
   const right=book.instant(row.date,row.end+(row.extras||[]).reduce((n,line)=>n+line.minutes,0),row.region)
   if(right<=from)before=Math.min(before,(from-right)/60000)
   if(left>=until)after=Math.min(after,(left-until)/60000)
  }
  const gaps=[]
  if(!extending&&before<buffer)gaps.push('距上一段安排结束只隔 '+before+' 分钟')
  if(after<buffer)gaps.push('距下一段安排只剩 '+after+' 分钟')
  if(!gaps.length)return null
  const warning={message:gaps.join('，')+'。你通常会预留 '+buffer+' 分钟。'}
  // 调整建议须能同时容纳前后路程，保持完整时长，不跨日或跨夏令时跳变。
  const shift=before<buffer?buffer-before:after-buffer
  if(!extending&&before+after>=2*buffer&&start+shift>=0&&end+shift<1440&&
    book.instant(date,start+shift,region)===from+shift*60000&&book.instant(date,end+shift,region)===until+shift*60000){
   warning.suggested={start:start+shift,end:end+shift}
  }
  return warning
 }
 // 只带入勾选过的报价和原始时段。回复正文可能经过编辑，不能据此推断收款。
 function booking(db,{date,start,end},rate){
  const seed=book.tripDraft(db)
  if(!rate)seed.hourlyRate=seed.price=null
  return {...seed,date,start,end}
 }
 return {chat,commute,booking}
})(typeof module!=='undefined'?require('./book'):Book)
if(typeof module!=='undefined')module.exports=Intake
