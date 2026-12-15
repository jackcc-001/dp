'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {runInNewContext}=require('node:vm')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const Book=require('../public/book')
const {preferred,searchText,link,draftRegion}=require('../public/place-maps')

test('按地点城市排列首选地图，手填过城市时优先于旧城市的时区',()=>{
 for(const place of Book.places)assert.equal(preferred(place),place.map)
 for(const city of ['上海市','广州市','中国北京','北京市朝阳区','广东省中山市','重庆','郑州','南宁','Shenzhen','烟台市','威海','张家界','常州市武进区']){
  assert.equal(preferred({...Book.japan,city}),'amap',city)
 }
 for(const city of ['東京','京都市','中国香港','澳门','台北','高雄','臺中市','新北市','大阪']){
  assert.equal(preferred({...Book.china,city}),'google',city)
 }
 assert.equal(preferred({city:'测试地点',zone:'Asia/Shanghai'}),'amap')
 assert.equal(preferred({city:'测试地点',map:'amap'}),'amap')
 assert.equal(preferred({city:'测试地点',map:'amap',zone:'Asia/Tokyo'}),'google')
 assert.equal(preferred({city:'测试地点'}),'google')
})

test('从异地收藏新建行程只调整城市、时区和地图，不改变常用币种或原设置',()=>{
 const region=Object.freeze({...Book.japan,currency:'USD'})
 for(const city of ['上海','上海市','广东省珠海市','西安','厦门']){
  assert.deepEqual(draftRegion(region,city),{...region,city,zone:Book.china.zone,map:'amap'})
 }
 for(const city of ['东京','京都市','東京','Osaka']){
  assert.deepEqual(draftRegion(Book.china,city),{...Book.china,city,zone:Book.japan.zone,map:'google'})
 }
 assert.deepEqual(draftRegion(region,'未收录的城市'),{...region,city:'未收录的城市'})
 assert.equal(draftRegion(region,'伦敦').zone,'Europe/London')
 assert.equal(region.city,'东京')
})

test('只用城市和地址或地点名，不重复城市，不附加其他资料',()=>{
 const point={city:'东京',title:'示例地点',note:'私人备注',text:'碰面说明',photoId:'照片'}
 assert.equal(searchText(point),'东京 示例地点')
 assert.equal(searchText({...point,address:'   '}),'东京 示例地点')
 assert.equal(searchText({...point,address:'東京都示例地址'}),'東京都示例地址')
 assert.equal(searchText({...point,address:'示例地址'}),'东京 示例地址')
 assert.equal(searchText({city:'上海市',title:'上海示例地点'}),'上海示例地点')
 assert.equal(searchText({title:' 地点 '}),'地点')
})

test('地图搜索词作为独立参数编码，只允许预设地图目的地',()=>{
 const input='测试 + A&B #1 ?query=另一个地点 / 東京'
 for(const [key,base,param] of [
  ['google','https://www.google.com/maps/search/','query'],
  ['amap','https://uri.amap.com/search','keyword'],
  ['apple','https://maps.apple.com/search','query']
 ]){
  const url=new URL(link(key,input))
  assert.equal(url.origin+url.pathname,base)
  assert.deepEqual(url.searchParams.getAll(param),[input])
  assert.equal(url.hash,'')
  if(key==='google')assert.equal(url.searchParams.get('api'),'1')
  assert.equal(link(key,'   '),'')
 }
})

test('选择地图后仍可改词、手动复制和返回收藏，不请求网络、不覆盖手帖',async()=>{
 let html,copied,back=false,selection
 const nodes=new Map()
 function get(selector){
  if(!nodes.has(selector))nodes.set(selector,{
   isConnected:true,focus(){},select(){},setSelectionRange(start,end){selection=[start,end]},
   setAttribute(name,value){this[name]=value},removeAttribute(name){delete this[name]}
  })
  return nodes.get(selector)
 }
 const context={Book,get,URLSearchParams,modal:(title,content)=>{html=content},icon:()=>'',navigator:{}}
 const src=readFileSync(join(__dirname,'../public/place-maps.js'),'utf8')
 const maps=runInNewContext(src+'\nPlaceMaps',context)
 const place=Object.freeze({city:'北京',title:'</textarea><b>测试</b>',note:'不公开'})
 maps.show(place,()=>{back=true})
 assert.ok(html.indexOf('高德地图')<html.indexOf('Google Maps'))
 assert.equal(html.match(/target="_blank" rel="noopener noreferrer"/g).length,3)
 assert.doesNotMatch(html,/不公开|<b>|iframe/)
 const input=get('#mapQuery'),button=get('#mapCopy')
 assert.equal(input.value,'北京 '+place.title)
 input.value='测试的新地点'
 input.oninput()
 await button.onclick()
 assert.deepEqual(selection,[0,input.value.length])
 assert.match(get('#mapStatus').textContent,/长按复制/)
 context.navigator.clipboard={writeText:async text=>{copied=text}}
 await button.onclick()
 assert.equal(copied,input.value)
 for(const key of ['amap','apple','google']){
  assert.equal(get(`[data-map="${key}"]`).href,link(key,input.value))
 }
 input.value=' '
 input.oninput()
 assert.ok(button.disabled)
 assert.equal(get('[data-map="amap"]').href,undefined)
 get('#mapBack').onclick()
 assert.ok(back)
 maps.show({city:'东京',title:'示例地点'})
 assert.ok(html.indexOf('Google Maps')<html.indexOf('高德地图'))
 assert.doesNotMatch(html,/返回收藏/)
})
