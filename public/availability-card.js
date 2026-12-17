'use strict'
// 海报只接受这一次选定的公开文字和空档，不读取手帖或账号。
const AvailabilityCard=(()=>{
 const options=typeof module==='undefined'?CardOptions:require('./card-options.js')
 const scenic=[
  ['fuji','富士山','#153f54','#e1f1f4','#326579'],
  ['tower','东京塔','#582c44','#fce9de','#954734'],
  ['street','东京街景','#174838','#e6f0e5','#42694e'],
  ['sakura','樱花','#613348','#fbe9ed','#934965']
 ].map(([id,label,ink,tint,accent])=>({id,label,ink,tint,accent,src:'card-'+id+'.webp',thumb:'card-'+id+'-sm.webp'}))
 function themes(zone){
  const japan=zone==='Asia/Tokyo'
  const src=japan?'ginza.webp':'walk.webp'
  const original={id:'original',label:japan?'银座':'湖畔',src,thumb:src,ink:'#204839',tint:'#f2eddc',accent:'#716035'}
  return japan?[...scenic,original]:[original,...scenic]
 }
 const cities=new Map(Object.entries({
  东京:'TOKYO',京都:'KYOTO',大阪:'OSAKA',横滨:'YOKOHAMA',福冈:'FUKUOKA',奈良:'NARA',
  神户:'KOBE',札幌:'SAPPORO',北海道:'HOKKAIDO',名古屋:'NAGOYA',冲绳:'OKINAWA',镰仓:'KAMAKURA'
 }))
 const serif='"Songti SC","Hiragino Mincho ProN","Noto Serif CJK SC",serif'
 const sans='Arial,"PingFang SC","Hiragino Sans GB",sans-serif'
 const paper='#fffcf5'

 function draw(canvas,theme,image,{city,kind,windows,local,name,about,quote,terms},scale=1.5){
  const {ink,tint,accent}=theme
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('当前设备无法创建画布')
  const measure=t=>ctx.measureText(t).width
  const font=(size,weight=400,family=sans)=>{ctx.font=weight+' '+size+'px '+family}
  // 先按 1080 宽排版。长卡限制画布最长边，避免手机浏览器导出空白图。
  font(54,700,serif)
  const titles=options.titleLines(kind,944,measure)
  const size=Math.min(titles.length>1?60:68,Math.floor(54*944/Math.max(...titles.map(measure))))
  const lineHeight=size+18,heading=144+(titles.length-1)*lineHeight
  const sections=[]
  function section(label,value='',body=''){
   font(44,700)
   const headline=value?options.wrap(value,710,measure):[]
   font(40)
   const paragraphs=body.trim().split(/\s*\n\s*/)
   // 旧介绍可能来自逐行粘贴。换行过多时只在海报上合并段落，保留所有文字。
   const lines=body?(paragraphs.length>12?[paragraphs.join(' ')]:paragraphs).flatMap(t=>options.wrap(t,944,measure)):[]
   sections.push({label,headline,lines,height:Math.max(1,headline.length)*58+(lines.length?12+lines.length*56:0)})
  }
  if(name||about)section('关于我',name,about)
  if(quote||terms)section('预约说明',quote,terms)
  const details=sections.length?sections.reduce((sum,s)=>sum+s.height,0)+(sections.length-1)*38:144
  const n=windows.length,step=n>7?72:82
  const ticket=n===1?220:94+step*n
  const base=heading+ticket+44+details+114
  const hero=!image?330:theme.id==='original'?400:Math.max(510,Math.min(608,1440-base))
  const height=Math.max(1440,hero+base)
  const space=height-base-hero
  scale=Math.min(scale,4096/height)
  canvas.width=Math.round(1080*scale)
  canvas.height=Math.round(height*scale)
  ctx.scale(canvas.width/1080,canvas.height/height)
  ctx.fillStyle=paper;ctx.fillRect(0,0,1080,height)
  function text(value,x,y,max,color=ink,align='left'){
   ctx.fillStyle=color;ctx.textAlign=align;ctx.fillText(value,x,y,max)
  }
  function box(x,y,w,h,r,color){
   ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()
  }
  function line(x1,y1,x2,y2,color,width=2){
   ctx.strokeStyle=color;ctx.lineWidth=width
   ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()
  }
  if(image){
   const ratio=Math.max(1080/image.naturalWidth,hero/image.naturalHeight)
   const w=image.naturalWidth*ratio,h=image.naturalHeight*ratio
   ctx.save();ctx.beginPath();ctx.rect(0,0,1080,hero);ctx.clip()
   // 塔尖紧靠上沿，其他画面保留湖面和街道。
   ctx.drawImage(image,(1080-w)*.66,theme.id==='tower'?0:(hero-h)*.55,w,h)
   ctx.restore()
  }else box(0,0,1080,hero,0,tint)
  const wash=ctx.createLinearGradient(0,0,505,200)
  wash.addColorStop(0,'rgba(255,252,245,.48)');wash.addColorStop(1,'rgba(255,252,245,0)')
  ctx.fillStyle=wash;ctx.fillRect(0,0,1080,hero)
  const latin=cities.get(city)
  const stampY=latin?67:95
  font(140,700,serif)
  const citySize=Math.min(140,Math.max(46,Math.floor(140*355/measure(city))))
  font(citySize,700,serif)
  const rows=options.wrap(city,355,measure)
  const pitch=Math.min(58,204/rows.length)
  if(rows.length>1)font(Math.floor(pitch*.9),700,serif)
  rows.forEach((row,i)=>text(row,60,stampY+65+(rows.length===1?citySize*.33:(i+1-rows.length/2-.15)*pitch),355))
  const stampX=82+Math.min(355,Math.max(...rows.map(measure)))
  box(stampX,stampY,64,130,10,'#bd392c')
  font(48,700,serif)
  text('可',stampX+32,stampY+53,54,paper,'center')
  text('约',stampX+32,stampY+111,54,paper,'center')
  if(latin){
   font(31,700)
   text(latin.split('').join('  '),70,268,362)
  }

  const top=hero+heading+space*.33
  font(size,700,serif)
  titles.forEach((title,i)=>text(title,540,(hero+top)/2+size*.34+(i-(titles.length-1)/2)*lineHeight,944,ink,'center'))
  box(60,top,960,ticket,26,tint)
  if(n===1){
   const {date,start,end}=windows[0]
   const parts=/^(\d+年)(\d+月\d+日)\s+(.+)$/.exec(date)
   const split=454
   ctx.setLineDash([7,9]);line(split,top+26,split,top+ticket-26,accent+'70',2.5);ctx.setLineDash([])
   for(const y of [top,top+ticket]){
    ctx.fillStyle=paper;ctx.beginPath();ctx.arc(split,y,15,0,Math.PI*2);ctx.fill()
   }
   font(66,700);text(parts?parts[2]:date,257,top+102,350,ink,'center')
   font(70,700);text(start+' – '+end,737,top+102,508,ink,'center')
   font(38,500)
   if(parts)text(parts[1]+'   '+parts[3],257,top+171,346,accent,'center')
   text(local,737,top+171,496,accent,'center')
  }else{
   font(36,600)
   text('可约时段',102,top+58,280,accent)
   text(local,978,top+58,580,accent,'right')
   ctx.setLineDash([7,9]);line(102,top+81,978,top+81,accent+'58');ctx.setLineDash([])
   windows.forEach(({date,start,end},i)=>{
    const y=top+81+(i+.5)*step+14
    font(40,500);text(date,102,y,484)
    font(48,700);text(start+' – '+end,978,y,371,ink,'right')
   })
  }
  let y=top+ticket+44+space*.4
  for(const s of sections){
   box(68,y+8,7,40,3,accent)
   font(38,600);text(s.label,94,y+42,172,accent)
   font(44,700);s.headline.forEach((value,i)=>text(value,290,y+44+i*58,710))
   font(40);s.lines.forEach((value,i)=>text(value,68,y+s.height-17-(s.lines.length-i-1)*56,944))
   y+=s.height+38
  }
  if(!sections.length){
   font(52,700,serif);text('这次想去哪里？',68,y+51,620)
   font(38);text('告诉我想去的地方，一起商量怎么走。',68,y+129,730,accent)
   // 手绘虚线和纸飞机留在空白处，不覆盖个人介绍。
   ctx.setLineDash([8,9]);ctx.lineWidth=3;ctx.strokeStyle=accent
   ctx.beginPath();ctx.moveTo(772,y+130);ctx.bezierCurveTo(935,y+96,764,y+15,810,y+98)
   ctx.quadraticCurveTo(844,y+145,925,y+59);ctx.stroke();ctx.setLineDash([])
   ctx.beginPath();ctx.moveTo(905,y+40);ctx.lineTo(1008,y+2);ctx.lineTo(966,y+105)
   ctx.lineTo(945,y+63);ctx.closePath();ctx.fillStyle=accent;ctx.fill()
   line(944,y+64,991,y+19,paper,4)
  }
  const foot=height-52
  line(365,foot-10,444,foot-10,'#ccd0c8');line(636,foot-10,715,foot-10,'#ccd0c8')
  font(29,500);text('带路手帖',540,foot,160,'#79807a','center')
 }
 return {themes,draw}
})()
if(typeof module!=='undefined')module.exports=AvailabilityCard
