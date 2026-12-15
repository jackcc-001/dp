'use strict'

const PlaceMaps=(book=>{
 const providers={
  google:['Google Maps','https://www.google.com/maps/search/'],
  amap:['高德地图','https://uri.amap.com/search'],
  apple:['苹果地图','https://maps.apple.com/search']
 }
 // 手动填写城市时可能还保留着上一个城市的时区和地图偏好。
 const mainland=new Set(('石家庄 太原 呼和浩特 沈阳 长春 哈尔滨 合肥 福州 南昌 郑州 南宁 海口 贵阳 拉萨 兰州 西宁 银川 乌鲁木齐 天津 大连 宁波 无锡 东莞 佛山 珠海 惠州 中山 桂林 丽江 大理 温州 绍兴 泉州 济南 '+
  '秦皇岛 唐山 保定 邯郸 承德 张家口 大同 平遥 包头 鄂尔多斯 延吉 丹东 吉林 牡丹江 常州 徐州 扬州 南通 镇江 盐城 昆山 嘉兴 湖州 金华 义乌 舟山 台州 黄山 芜湖 漳州 莆田 景德镇 九江 赣州 烟台 威海 潍坊 淄博 临沂 曲阜 洛阳 开封 宜昌 襄阳 张家界 岳阳 凤凰 汕头 江门 潮州 湛江 柳州 北海 万宁 陵水 绵阳 乐山 九寨沟 遵义 西双版纳 香格里拉 敦煌 喀什 '+
  'beijing shanghai shenzhen guangzhou chengdu chongqing hangzhou nanjing xian suzhou wuhan tianjin').split(' '))
 const compact=value=>value.normalize('NFKC').toLowerCase().replace(/[\s'’]/g,'').replaceAll('東','东').replaceAll('臺','台')
 const byCity=new Map(book.places.map(item=>[compact(item.city),item]))
 function presetFor(city){
  const name=compact(city).replace(/市$/,'')
  const local=name.replace(/^(?:中[国國](?:大[陆陸])?|china),?/,'').split('市')[0]
  return byCity.get(name)||byCity.get(local)
 }
 function preferred({city='',zone,map}){
  const name=compact(city).replace(/市$/,'')
  const preset=presetFor(city)
  if(preset)return preset.map
  const local=name.replace(/^(?:中[国國](?:大[陆陸])?|china),?/,'')
  if(mainland.has(local.split('市')[0]))return 'amap'
  if(/香港|澳[门門]|台[湾灣北中南]|高雄|新北|桃[园園]|新竹|基隆|hongkong|maca[ou]|taiwan|taipei|日本|japan|东京都|tokyo|osaka|kyoto/.test(name))return 'google'
  if(/^(?:中[国國]|china|河北|山西|辽宁|吉林|黑龙江|江苏|浙江|安徽|福建|江西|山东|河南|湖北|湖南|广东|海南|四川|贵州|云南|陕西|甘肃|青海|内蒙古|广西|西藏|宁夏|新疆)/.test(name))return 'amap'
  if(['Asia/Shanghai','Asia/Urumqi','Asia/Chongqing','Asia/Harbin','PRC'].includes(zone))return 'amap'
  return !zone&&map==='amap'?'amap':'google'
 }
 // 从收藏新建时只带入服务城市和可识别的时区。沿用自己的收款币种、回程卡语言。
 function draftRegion(current,city){
  if(city===current.city)return {...current}
  const preset=presetFor(city)
  const map=preferred({city})
  const name=compact(city)
  const zone=preset?.zone||(map==='amap'?book.china.zone:
   /日本|japan|东京都|tokyo|osaka|kyoto/.test(name)?book.japan.zone:
   /香港|hongkong/.test(name)?'Asia/Hong_Kong':/澳[门門]|maca[ou]/.test(name)?'Asia/Macau':current.zone)
  return {...current,city,zone,map}
 }
 function searchText({city='',title='',address=''}){
  const place=address?.trim()||title.trim()
  const name=compact(city).replace(/市$/,'')
  return !name||compact(place).includes(name)?place:[city.trim(),place].filter(Boolean).join(' ')
 }
 function link(key,query){
  const text=query.trim()
  if(!text)return ''
  const params=key==='amap'?{keyword:text,view:'map',callnative:1}:
   key==='google'?{api:1,query:text}:{query:text}
  return providers[key][1]+'?'+new URLSearchParams(params)
 }
 async function copy(input,status){
  const text=input.value
  if(!text.trim())return
  try{
   await navigator.clipboard.writeText(text.trim())
   if(input.value===text)status.textContent='地点已复制'
  }catch{
   if(!input.isConnected||input.value!==text)return
   input.focus()
   input.select()
   input.setSelectionRange(0,text.length)
   status.textContent='已选中地点，请长按复制。'
  }
 }
 function show(place,back){
  const first=preferred(place)
  const order=[first,first==='amap'?'google':'amap','apple']
  modal('选择地图',`<div class="place-maps">
   <div class="row"><label for="mapQuery">搜索地点</label>
    <button type="button" class="text" id="mapCopy">${icon('copy',17)}复制地点</button></div>
   <textarea id="mapQuery" rows="2" placeholder="输入地点名称或地址"></textarea>
   <p class="meta" id="mapStatus" role="status"></p>
   <div class="map-links">${order.map((key,i)=>`<a class="${i?'plain':'primary'}" data-map="${key}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${providers[key][0]}<span aria-hidden="true">↗</span></a>`).join('')}</div>
   <p class="meta">可修改搜索词，只发给你选的地图。打不开时，换一个地图或复制地点即可。</p>
   ${back?'<button type="button" class="text wide" id="mapBack">返回收藏</button>':''}
  </div>`)
  const input=get('#mapQuery'),button=get('#mapCopy'),status=get('#mapStatus')
  input.value=searchText(place)
  input.oninput=()=>{
   const empty=!input.value.trim()
   button.disabled=empty
   status.textContent=empty?'先填入地点名称或地址。':''
   for(const key of order){
    const anchor=get(`[data-map="${key}"]`)
    if(empty)anchor.removeAttribute('href')
    else anchor.href=link(key,input.value)
    anchor.setAttribute('aria-disabled',String(empty))
   }
  }
  input.oninput()
  button.onclick=()=>copy(input,status)
  if(back)get('#mapBack').onclick=()=>back()
 }
 return {show,preferred,searchText,link,draftRegion}
})(typeof module!=='undefined'?require('./book'):Book)
if(typeof module!=='undefined')module.exports=PlaceMaps
