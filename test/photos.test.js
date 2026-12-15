'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {randomUUID,randomBytes} = require('node:crypto')
const {PGlite} = require('@electric-sql/pglite')
const {createHandler} = require('../lib/service')
const {context} = require('../lib/auth')
const {init} = require('../scripts/init')
const Book = require('../public/book')

// 一张单色 JPEG，不依赖相册、外部图片或解码库。
function picture(width=1) {
  const segment = (marker,...data)=>Buffer.from([0xff,marker,0,data.length+2,...data])
  const bytes = Buffer.concat([
    Buffer.from([0xff,0xd8]),segment(0xdb,0,...Array(64).fill(1)),
    segment(0xc0,8,0,1,width>>8,width&255,1,1,0x11,0),
    ...[0,16].map(id=>segment(0xc4,id,1,...Array(15).fill(0),0)),
    segment(0xda,1,1,0,0,63,0),Buffer.from([0x3f,0xff,0xd9])
  ])
  return 'data:image/jpeg;base64,'+bytes.toString('base64')
}
const newId = ()=>randomBytes(16).toString('hex')

test('收藏照片按账号隔离，旧库升级、重跑及多设备交替保存',async t=>{
  const db = new PGlite()
  t.after(()=>db.close())
  const query = async (sql,params=[]) => (await db.query(sql,params)).rows
  const migrate = statements=>db.transaction(async tx=>{
    for (const sql of statements) await tx.exec(sql)
  })
  const adminPath=newId(),adminPassword=newId()
  const handler=createHandler({query,adminPath,adminPassword})
  const headers={host:'test.invalid',origin:'https://test.invalid','content-type':'application/json'}
  async function request(url,body,cookie,expected=200,params) {
    const req={url,method:body?'POST':'GET',body,headers:{...headers,cookie},query:params}
    const res={
      setHeader(key,value){if(key==='Set-Cookie')this.cookie=value.split(';')[0]},
      end(value){this.body=JSON.parse(value)}
    }
    await handler(req,res)
    assert.equal(res.statusCode,expected,url+' '+(res.body.error||''))
    return {...res.body,...(res.cookie?{cookie:res.cookie}:{})}
  }
  // 预置升级前的账号、收藏、有效会话和版本号。
  await db.exec(`
    CREATE TABLE users (id uuid PRIMARY KEY, username text NOT NULL UNIQUE, salt text NOT NULL,
      hash text NOT NULL, registered_on date NOT NULL, book jsonb NOT NULL, revision integer NOT NULL);
    CREATE TABLE sessions (digest text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id),
      expires_at timestamptz NOT NULL)`)
  const id=randomUUID(),secondId=randomUUID(),account='收藏甲',secondAccount='收藏乙'
  const place={id:'old',title:'测试地点',city:'东京',note:'旧版备注'}
  const original={...Book.blank(),favorites:[place]}
  const revision=7
  for(const [uid,name] of [[id,account],[secondId,secondAccount]]) {
    await query("INSERT INTO users VALUES ($1,$2,'','',current_date,$3::jsonb,$4)",[uid,name,JSON.stringify(original),revision])
  }
  async function device(uid) {
    const cookie='__Host-walkbook_user='+newId()+newId()
    const {sid}=context({headers:{...headers,cookie}},null,query,false,adminPassword)
    await query("INSERT INTO sessions VALUES ($1,$2,now()+interval '1 hour')",[sid,uid])
    return cookie
  }
  const mobile=await device(id),tablet=await device(id),other=await device(secondId)
  const photoId=newId(),image=picture()
  const details={address:'东京都中央区一丁目',category:'美食',tags:['雨天可去','适合亲子'],pin:true,photoId}
  const endpoint='/api/favorite-photo',read=endpoint+'?photoId='+photoId
  const upload={account,photoId,image}
  const change={account,revision,book:{...original,favorites:[{...place,details}]},placeDetails:1}
  const session=()=>request('/api/session',null,tablet)

  await t.test('升级前的会话、版本号与手帖内容均保留',async()=>{
    await init({migrate})
    await init({migrate})
    assert.deepEqual(await session(),{account,book:original,revision})
  })
  await t.test('访客、运营后台、其他账号无权查看或代传，拒绝错误格式及超限请求',async()=>{
    const admin=(await request('/'+adminPath+'/login',{password:adminPassword},'')).cookie
    for (const cookie of ['',admin]) {
      await request(endpoint,upload,cookie,401)
      await request(read,null,cookie,401)
    }
    await request('/'+adminPath+'/favorite-photo',upload,admin,404)
    await request(endpoint,upload,other,409)
    await request(endpoint,{...upload,photoId:'invalid'},mobile,400)
    await request(endpoint,{...upload,extra:true},mobile,400)
    await request(read+'&photoId='+photoId,null,mobile,400)
    await request(endpoint,null,mobile,400)
    for(const bad of [image.replace('jpeg','png'),image+' ',picture(2049),image.slice(0,-4),'data:image/jpeg;base64,/9j/2Q==']) {
      await request(endpoint,{...upload,image:bad},mobile,400)
    }
    await request(endpoint,{...upload,image:'data:image/jpeg;base64,'+Buffer.alloc(160*1024+1).toString('base64')},mobile,413)
    await request(endpoint,{...upload,image:'x'.repeat(230000)},mobile,413)
    assert.deepEqual(await query('SELECT photo_id FROM favorite_photos'),[])
  })
  await t.test('上传允许原内容重试，未保存时不可读取，不同账号和未上传的照片无法绑定',async()=>{
    await request('/api/book',change,mobile,409)
    assert.deepEqual(await request(endpoint,upload,mobile),{photoId})
    assert.deepEqual(await request(endpoint,upload,mobile),{photoId})
    await request(endpoint,{...upload,image:picture(2)},mobile,409)
    await request(read,null,tablet,404)
    await request('/api/book',{...change,account:secondAccount},other,409)
    await request('/api/book',{...change,revision:revision-1},mobile,409)
    assert.deepEqual(await session(),{account,book:original,revision})
    assert.deepEqual(await request('/api/book',change,mobile),{revision:revision+1})
    // 模拟写入成功后断线，只有整本相同的原请求可以重试。
    assert.deepEqual(await request('/api/book',change,mobile),{revision:revision+1})
    await request('/api/book',{...change,book:original},mobile,409)
    await init({migrate})
    assert.deepEqual((await session()).book,change.book)
    await request(endpoint,upload,mobile)
    await request(read,null,other,404)
    assert.deepEqual(await request(read,null,tablet),{image})
    assert.deepEqual(await request('/api/handle',null,tablet,200,{action:'favorite-photo',photoId}),{image})
  })
  await t.test('V3.4 改名换序后按原编号补回详情，V3.3 不认识整个收藏也能继续保存',async()=>{
    const edited={...place,title:'改过的名字',note:'新备注'}
    const added={...place,id:'other',title:'新增地点'}
    const legacy={account,revision:revision+1,book:{...original,favorites:[added,edited]}}
    await request('/api/book',legacy,other,409)
    await request('/api/book',legacy,mobile)
    await request('/api/book',legacy,tablet,409)
    const expected=[added,{...edited,details}]
    assert.deepEqual((await session()).book.favorites,expected)
    const {defaults,favorites,...older}=original
    await request('/api/book',{account,revision:revision+2,book:older},tablet)
    assert.deepEqual((await session()).book,{...original,defaults,favorites:expected})
    assert.deepEqual(await request(read,null,mobile),{image})
  })
  await t.test('换图失败时保留原件，成功后立即删除原图，新页面可主动清空，失效暂存下次清理',async()=>{
    const next=newId(),orphan=newId(),nextImage=picture(2)
    for (const key of [next,orphan]) await request(endpoint,{...upload,photoId:key,image:nextImage},mobile)
    const book={...original,favorites:[{...place,details:{...details,photoId:next}}]}
    const replacement={...change,book,revision:revision+3}
    await request('/api/book',{...replacement,revision},mobile,409)
    assert.deepEqual(await request(read,null,tablet),{image})
    await request('/api/book',replacement,mobile)
    await request(read,null,tablet,404)
    assert.deepEqual(await request(endpoint+'?photoId='+next,null,tablet),{image:nextImage})
    assert.deepEqual(await query('SELECT photo_id FROM favorite_photos WHERE expires_at IS NULL'),[{photo_id:next}])
    await query("UPDATE favorite_photos SET expires_at=now()-interval '1 second' WHERE photo_id=$1",[orphan])
    await request('/api/book',{...change,book:original,revision:revision+4},tablet)
    assert.deepEqual(await query('SELECT photo_id FROM favorite_photos'),[])
    assert.deepEqual((await session()).book,original)
  })
  await t.test('V3.3 至 V3.5.0 旧页改介绍时保留可约卡服务、预约要求和照片，新页可清空设置',async()=>{
    const offer={kind:'城市散步 · 日语翻译',terms:'提前一天确认',showPrice:true,showMinimum:true}
    const full={...change.book,profile:{name:'昵称',about:'自我介绍',offer}}
    const modern={account,placeDetails:1,cardProfile:1,revision:revision+5,book:full}
    await request(endpoint,upload,mobile)
    await request('/api/book',modern,mobile)
    assert.deepEqual(await request('/api/book',modern,mobile),{revision:revision+6})
    assert.deepEqual((await session()).book,full)
    const legacy={...change,revision:revision+6,book:{...change.book,profile:{name:'昵称 2',about:'换了介绍'}}}
    await request('/api/book',legacy,other,409)
    await request('/api/book',legacy,tablet)
    assert.deepEqual(await request('/api/book',legacy,tablet),{revision:revision+7})
    await request('/api/book',{...legacy,book:original},tablet,409)
    assert.deepEqual((await session()).book.profile,{...legacy.book.profile,offer})
    const edited={...original,profile:{name:'昵称 3',about:'V3.4'}}
    await request('/api/book',{account,revision:revision+7,book:edited},tablet)
    assert.deepEqual((await session()).book,{...full,profile:{...edited.profile,offer}})
    const {defaults,favorites,...oldest}=edited
    oldest.profile={name:'',about:''}
    await request('/api/book',{account,revision:revision+8,book:oldest},tablet)
    assert.deepEqual((await session()).book,{...full,profile:{...oldest.profile,offer}})
    assert.deepEqual(await request(read,null,tablet),{image})
    await request('/api/book',{...modern,revision:revision+9,book:{...full,profile:{...oldest.profile,offer:{showPrice:'yes'}}}},mobile,400)
    await request('/api/book',{...modern,revision:revision+9,book:original},mobile)
    assert.deepEqual((await session()).book,original)
    assert.deepEqual((await request('/api/session',null,other)).book,original)
  })
  await t.test('数据库限制同一账号上传量，预留换图空间，删除旧收藏释放配额',async()=>{
    const keys=Array.from({length:105},newId)
    await query(`INSERT INTO favorite_photos(user_id,photo_id,slot,image)
      SELECT $1,key,n,decode($3,'base64') FROM unnest($2::text[]) WITH ORDINALITY AS ids(key,n)`,
    [secondId,keys,image.split(',')[1]])
    await request(endpoint,{...upload,account:secondAccount},other,409)
    const favorites=keys.slice(0,101).map((key,i)=>({...place,id:'f'+i,title:'地点'+i,details:{photoId:key}}))
    const full={...change,account:secondAccount,book:{...original,favorites}}
    assert.match((await request('/api/book',full,other,409)).error,/100 张/)
    favorites.pop()
    await request('/api/book',full,other)
    const empty={...original,favorites:[]}
    await request('/api/book',{account:secondAccount,revision:revision+1,book:empty},other)
    assert.equal((await query('SELECT photo_id FROM favorite_photos')).length,5)
    await request(endpoint,{...upload,account:secondAccount},other)
  })
})
