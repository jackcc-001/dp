'use strict'

const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const {runInNewContext}=require('node:vm')
const Book=require('../public/book')

// 在两个页面间共享浏览器存储，模拟断网、重试和日本午夜。
const source=readFileSync(join(__dirname,'../public/account.js'),'utf8')
function browser(){
 const storage=new Map(),requests=[]
 let now=Date.parse('2026-12-15T14:59:00Z'),online=true
 const localStorage={
  getItem:key=>storage.get(key)??null,
  setItem:(key,value)=>storage.set(key,value),
  removeItem:key=>storage.delete(key)
 }
 function page(){
  return runInNewContext(source+`
   ({recordUse,clearOldGuestDay,guestDayKey,guestOptOut,save})`,{
   Book,crypto,localStorage,AbortSignal,navigator:{},
   window:{addEventListener(){}},
   document:{documentElement:{dataset:{server:'1'}},addEventListener(){}},
   today:region=>Book.wall(region,now).toISOString().slice(0,10),
   fetch:async(url,options)=>{
    requests.push({url,body:JSON.parse(options.body)})
    if(!online)throw Error('offline')
    return {ok:true,json:async()=>({ok:true})}
   }
  })
 }
 return {storage,requests,page,setOnline:value=>{online=value},midnight:()=>{now+=60000}}
}

test('访客只在使用功能时上报，当天跨页面去重，次日使用新随机标记',async()=>{
 const b=browser(),first=b.page(),second=b.page()
 await first.recordUse('open')
 await first.recordUse('profile')
 first.save()
 assert.equal(b.requests.length,0)
 await first.recordUse('trip')
 await second.recordUse('bill')
 await first.recordUse('share')
 assert.equal(b.requests.length,1)
 const [{url,body}]=b.requests
 assert.equal(url,'/api/guest-use')
 assert.deepEqual(Object.keys(body).sort(),['day','token'])
 assert.equal(body.day,'2026-12-15')
 assert.match(body.token,/^[a-f0-9]{32}$/)
 assert.equal(b.storage.get(first.guestDayKey),body.day)
 b.midnight()
 second.clearOldGuestDay()
 assert.equal(b.storage.has(first.guestDayKey),false)
 await second.recordUse('poster')
 assert.equal(b.requests[1].body.day,'2026-12-16')
 assert.notEqual(b.requests[1].body.token,body.token)
})

test('访客断网时保留同日重试标记，关闭后停止上报，跨日不重发',async()=>{
 const b=browser(),first=b.page()
 b.setOnline(false)
 await first.recordUse('schedule')
 await b.page().recordUse('returncard')
 assert.deepEqual(b.requests[0],b.requests[1])
 b.storage.set(first.guestOptOut,'off')
 b.setOnline(true)
 await first.recordUse('trip')
 b.midnight()
 await b.page().recordUse('poster')
 assert.equal(b.requests.length,2)
 b.storage.delete(first.guestOptOut)
 await first.recordUse('poster')
 assert.equal(b.requests.length,3)
 assert.notEqual(b.requests[2].body.token,b.requests[0].body.token)
})

test('仅查档期、打开编辑或回复不算访客使用，收藏和成功复制只发当日随机标记',async()=>{
 const b=browser(),page=b.page()
 for(const feature of ['trip_start','schedule_view','poster_start','reply_start'])await page.recordUse(feature)
 assert.equal(b.requests.length,0)
 await page.recordUse('favorite')
 await page.recordUse('reply_copy')
 assert.equal(b.requests.length,1)
 b.midnight()
 await page.recordUse('reply_copy')
 assert.equal(b.requests.length,2)
 assert.notEqual(b.requests[0].body.token,b.requests[1].body.token)
 for(const r of b.requests)assert.deepEqual(Object.keys(r.body).sort(),['day','token'])
})
