
'use strict'
const auth = require('./auth')
const {createHash} = require('node:crypto')
const {isDeepStrictEqual} = require('node:util')
const {fail} = auth
const Book = require('../public/book')
const feedback = require('./feedback')
const metrics = require('./metrics')
const photos = require('./photos')
const {validAdminPath,serveAsset} = require('./dashboard')
const maxBook = 4 * 1024 * 1024
const serverVersion = require('../package.json').version
const validVersion = /^(0|[1-9]\d{0,4})(\.(0|[1-9]\d{0,4})){2}$/
const validBuild = /^[0-9a-f]{20}$/
// 旧页面从回退缓存恢复时，只在 revision 不同时才会换掉内存里的手帖。
// 按隐藏范围区分版本区间。数据库仍用原来的非负 int4，不改数据或会话。
const filteredOffset = 2 ** 31
function viewOffset(ctx) {
  return !ctx.fullBook ? filteredOffset : ctx.cancelDeposits ? 0 : 2*filteredOffset
}
function hiddenTrip(ctx, trip) {
  return trip.cancelled && (!ctx.fullBook || (!ctx.cancelDeposits && trip.cancelDeposit))
}

// 兼容性按每次请求判断。同一账号、同一会话里可能同时开着新版和旧版。
// 仅筛掉发给旧页的副本，auth.session 始终从数据库取完整手帖。
function legacyView(ctx, session) {
  const book = session.book
  if (!book?.trips?.some(t=>hiddenTrip(ctx,t))) return session
  const trips = book.trips.filter(t=>!hiddenTrip(ctx,t))
  const id = trips.some(t=>t.id===book.id) ? book.id : trips[0]?.id || ''
  return {...session,revision:session.revision+viewOffset(ctx),book:{...book,trips,id}}
}

// 使用既有的活跃请求和切回前台的核对请求。旧页无版本头，不能用服务端版本代填。
// 两个 SQL 片段共用会话查出的 user_id，客户端不能指定账号。版本写入异常时仍执行原查询。
async function memberQuery(ctx, member, tail, params) {
  const prefix = `WITH member AS (${member})`
  const {version,build} = ctx.client
  if ((version==null&&build==null) ||
      (typeof version==='string'&&validVersion.test(version)&&typeof build==='string'&&validBuild.test(build))) {
    const n = params.length
    try {
      return await ctx.query(`${prefix},
        observed AS (
          INSERT INTO client_versions(user_id,seen_on,version,build)
          SELECT user_id,day,$${n+1}::text,$${n+2}::text FROM member
          ON CONFLICT (user_id) DO UPDATE SET seen_on=excluded.seen_on,version=excluded.version,build=excluded.build
          WHERE client_versions.seen_on < excluded.seen_on OR
            (client_versions.seen_on = excluded.seen_on AND
             (client_versions.version,client_versions.build) IS DISTINCT FROM (excluded.version,excluded.build))
        ),
        expired AS (
          DELETE FROM client_versions WHERE seen_on < $2::date - 34 AND user_id <> (SELECT user_id FROM member)
        )
        ${tail}`,[...params,version??null,build??null])
    } catch {} // 升级期间版本表不可用也不能阻碍核对手帖或收集原有统计。
  }
  return ctx.query(prefix+tail,params)
}

// 切回前台只查当前账号和手帖版本号，不传输整本手帖，也不增加活跃或实际使用天数。
async function revision(ctx) {
  if (!ctx.sid) return {account:null}
  const projection = ctx.cancelDeposits ? '' : ctx.fullBook
    ? `,u.book @> '{"trips":[{"cancelDeposit":{}}]}'::jsonb AS filtered`
    : `,u.book @> '{"trips":[{"cancelled":true}]}'::jsonb AS filtered`
  const [member] = await memberQuery(ctx,`SELECT s.user_id,$2::date AS day,u.username AS account,u.revision${projection} FROM sessions s
    JOIN users u ON u.id=s.user_id WHERE s.digest=$1 AND s.expires_at>now()`,
    ' SELECT * FROM member',[ctx.sid,ctx.today])
  if (!member) return {account:null}
  return {account:member.account,revision:member.revision+(member.filtered?viewOffset(ctx):0)}
}

// 旧页补全字段和新页核对原账只读同一账号。最终写入仍校验版本，防止并发覆盖。
async function currentBook(ctx, data) {
  const current = await auth.session(ctx)
  if (!current.account) fail(401,'登录已过期，请重新登录。')
  // V3.5.0 写入后若响应丢失，允许补齐旧页看不到的字段，再由 photos.save 比对整本。
  // 少一版的请求只能取回同一结果，不能写入。
  const retry = data.placeDetails===1 && current.revision===data.revision+1
  if (current.account!==data.account || (current.revision!==data.revision && !retry)) {
    fail(409,'手帖已在别处修改或切换了账号。请先导出本页备份再刷新。')
  }
  return current.book
}

// V3.3 整本提交时没有常用设置和收藏。
function completeLegacyBook(incoming, saved) {
  const currency = incoming.region?.currency ?? Book.japan.currency
  const defaults = saved.defaults ?? Book.workDefaults(currency)
  if (currency!==defaults.currency && [defaults.hourlyRate,defaults.price,defaults.deposit].some(n=>n!=null)) {
    fail(409,'已有常用报价或定金，旧页面无法安全更换币种。请先导出本页备份再刷新。')
  }
  // 更早的页面不认识时薪，不能将已记录的时长和单价悄悄改成一口价。
  const hourly = new Set(saved.trips.filter(t=>t.billing==='hourly').map(t=>t.id))
  if (incoming.trips.some(t=>t && t.billing===undefined && hourly.has(t.id))) {
    fail(409,'旧页面无法保留按小时计费的记录。请先导出本页备份再刷新。')
  }
  return {...incoming,defaults:{...defaults,currency},favorites:saved.favorites??[]}
}

// 首次转为带定金的取消单时，同一次同步可能还带有离线追加的收款、费用或退款。
// 保留已经入账的金额和流水顺序。已归档的单据交给写入时的整单比较。
function checkOriginalLedger(book, saved) {
  const before = new Map(saved.trips.map(t=>[t.id,t]))
  const preserved = (rows,next)=>isDeepStrictEqual(rows,next.slice(0,rows.length))
  for (const trip of book.trips) {
    if (!trip.cancelDeposit) continue
    const old = before.get(trip.id)
    if (!old || old.cancelled) continue
    if ((Book.currencyLocked(old) && old.region.currency!==trip.region.currency) ||
        (old.deposit.amount && old.deposit.amount!==trip.deposit.amount) ||
        !preserved(old.deposit.log,trip.deposit.log) || old.paid>trip.paid ||
        !preserved(old.expenses,trip.expenses) || !preserved(old.extras,trip.extras) ||
        (!old.pricePending && (trip.pricePending || old.price!==trip.price)) ||
        (old.hourlyRate!=null && old.hourlyRate!==trip.hourlyRate) ||
        (old.billedMinutes!=null && old.billedMinutes!==trip.billedMinutes)) {
      fail(409,'此次取消与原账目不一致，原件已保留。请先导出本页备份，再核对并单独保存账目。')
    }
  }
}

async function saveBook(ctx, data) {
  if (!ctx.sid) fail(401,'请登录后保存。')
  const offset = viewOffset(ctx)
  const filtered = offset>0 && Number.isSafeInteger(data.revision) && data.revision>=offset
  if (filtered) data = {...data,revision:data.revision-offset}
  if (typeof data.account!=='string' || !Number.isSafeInteger(data.revision) || data.revision<0 || data.revision>2147483646) {
    fail(400,'缺少有效的手帖版本。')
  }
  let raw = data.book, cancelled, priorLedger
  if (Array.isArray(raw?.trips)) {
    const noDefaults = raw.defaults===undefined, noFavorites = raw.favorites===undefined
    if (noDefaults!==noFavorites) fail(409,'手帖字段不完整，未覆盖原记录。请先导出本页备份再刷新。')
    const oldFavorites = data.placeDetails!==1 && Array.isArray(raw.favorites) && raw.favorites.length
    const oldProfile = data.cardProfile!==1
    // V3.6.0 保存时带 cancellations:1，但读请求不带版本能力，也收到精简的手帖。
    const oldTrips = !ctx.fullBook || data.cancellations!==1
    const hasDeposits = raw.trips.some(t=>t?.cancelDeposit!==undefined)
    if (hasDeposits && (!ctx.cancelDeposits || oldTrips)) fail(409,'当前页面无法处理取消单定金。请先导出本页备份，再更新手帖核对。')
    const saved = noDefaults || oldFavorites || oldProfile || oldTrips || filtered || hasDeposits ? await currentBook(ctx, data) : null
    if (hasDeposits) priorLedger = saved
    // V3.6.1–V3.6.5 仍要原样交回它看得见的普通取消单。只补齐没有发给它的部分。
    if (oldTrips || filtered) cancelled = saved.trips.filter(t=>oldTrips ? t.cancelled : hiddenTrip(ctx,t))
    if (filtered && !cancelled.length) fail(409,'手帖版本不匹配，请先导出本页备份再刷新。')
    if (noDefaults) raw = completeLegacyBook(raw, saved)
    else if (oldFavorites) {
      // V3.4 只知道收藏的四个文字字段。按原编号保留详情，不恢复用户主动删除的地点。
      const details = new Map((saved.favorites || []).map(item=>[item.id,item.details]))
      raw = {...raw,favorites:raw.favorites.map(item=>{
        const original = details.get(item?.id)
        return original ? {...item,details:original} : item
      })}
    }
    // 旧版仍能改昵称和介绍，但不会清掉新页面保存的服务或报价展示偏好。
    if (oldProfile) raw = {...raw,profile:{...raw.profile,offer:saved.profile?.offer}}
  }
  let book
  try { book = Book.read(raw) }
  catch { fail(400,'手帖格式、时间或金额有误。') }
  if (priorLedger) checkOriginalLedger(book,priorLedger)
  if (cancelled?.length) {
    // 旧页没收到的归档由服务端补齐。升级前已读取过整本的页面可能只丢了标记。
    const rows = new Map(book.trips.map(t=>[t.id,t]))
    const used = new Set([...book.blocks,...book.favorites].map(item=>item.id))
    for (const original of cancelled) {
      const entry = rows.get(original.id)
      // 重新取过精简副本的旧页面不应再带回同号普通单，即便金额刚好一致。
      if (used.has(original.id) || (entry && ((filtered && !entry.cancelled) ||
          !isDeepStrictEqual({...entry,cancelled:true},original)))) {
        fail(409,'这页无法修改或删除已取消的行程。请先导出本页备份再刷新。')
      }
      if (entry) entry.cancelled=true
      else book.trips.push(original)
    }
    if (book.trips.length>10000) fail(409,'含已取消的行程已超过上限，请先导出本页备份再刷新。')
    if (!book.id) book.id=book.trips[0].id
  }
  const json = JSON.stringify(book)
  if (Buffer.byteLength(json)>maxBook-1024) fail(413,'手帖已超过大小限制，请先导出备份。')
  const result = await photos.save(ctx,data,book,json)
  // 尚未重新取数的老页面保留原区间，下次恢复时仍能识别出需要换掉旧副本。
  return filtered ? {revision:result.revision+offset} : result
}

async function activity(ctx, data) {
  if (!metrics.features.includes(data.feature) || Object.keys(data).length!==1) fail(400,'不支持的功能类型。')
  if (!ctx.sid) fail(401,'请先登录。')
  const [result] = await memberQuery(ctx,'SELECT user_id,$2::date AS day FROM sessions WHERE digest=$1 AND expires_at>now()',`,
    recorded AS (INSERT INTO activity(user_id,day,feature)
      SELECT user_id,day,$3 FROM member ON CONFLICT DO NOTHING)
    SELECT 1 FROM member`,[ctx.sid,ctx.today,data.feature])
  if (!result) fail(401,'请先登录。')
  return {ok:true}
}

async function guestUse(ctx, data) {
  if (Object.keys(data).length!==2 || data.day!==ctx.today ||
      typeof data.token!=='string' || !/^[a-f0-9]{32}$/.test(data.token)) {
    fail(400,'访客统计只接受当天的随机标记。')
  }
  if (ctx.sid && (await ctx.query('SELECT 1 FROM sessions WHERE digest=$1 AND expires_at>now()',[ctx.sid])).length) {
    fail(409,'已登录，请刷新手帖。')
  }
  await auth.throttle(ctx,'guest-use',100)
  const digest = createHash('sha256').update(ctx.today+'/'+data.token).digest('hex')
  // 去重成功才累加，重试、同时打开的标签页都不会再加一次。
  await ctx.query(`
    WITH expired AS (DELETE FROM guest_seen WHERE day < $1::date),
    cleared AS (DELETE FROM guest_daily WHERE day < $1::date - 34),
    counted AS (
      INSERT INTO guest_seen(day,digest) VALUES ($1::date,$2)
      ON CONFLICT DO NOTHING RETURNING day
    )
    INSERT INTO guest_daily(day,used) SELECT day,1 FROM counted
    ON CONFLICT(day) DO UPDATE SET used=guest_daily.used+1`,[ctx.today,digest])
  return {ok:true}
}

const handlers = {
  'GET session':auth.session,
  'GET revision':revision,
  'POST login':(ctx,data)=>auth.signIn(ctx,data,false),
  'POST register':(ctx,data)=>auth.signIn(ctx,data,true),
  'POST logout':ctx=>auth.signOut(ctx,false),
  'POST book':saveBook,
  'POST favorite-photo':photos.upload,
  'GET favorite-photo':photos.read,
  'POST activity':activity,
  'POST guest-use':guestUse,
  'POST feedback':feedback.submit,
  'GET feedback':feedback.mine
}
async function listMembers(ctx, data, params) {
  await auth.requireAdmin(ctx)
  const status = params.get('status') ?? 'all'
  const version = params.get('version') ?? 'all'
  const page = params.get('page') ?? '1'
  if (!['all','new','today','week','used','repeat'].includes(status) ||
      !['all','current','older','legacy','unknown'].includes(version) || params.getAll('version').length>1 ||
      !/^[1-9]\d{0,6}$/.test(page) || Number(page)>1000000 ||
      params.getAll('status').length>1 || params.getAll('page').length>1) {
    fail(400,'请检查账号筛选条件和页码。')
  }
  const marker = ctx.getRelease?.()
  const build = marker?.version===serverVersion && validBuild.test(marker.build) ? marker.build : null
  return metrics.members(ctx.query,ctx.today,status,Number(page),version,{version:serverVersion,build})
}

const adminHandlers = {
  'POST login':auth.loginAdmin,
  'POST logout':ctx=>auth.signOut(ctx,true),
  'GET overview':async ctx=>{await auth.requireAdmin(ctx); return metrics.overview(ctx.query,ctx.today)},
  'GET members':listMembers,
  'GET analysis':async ctx=>{await auth.requireAdmin(ctx); return metrics.analysis(ctx.query,ctx.today)},
  'GET feedback':async (ctx,data,params)=>{await auth.requireAdmin(ctx); return feedback.list(ctx,params)},
  'POST update':async (ctx,data)=>{await auth.requireAdmin(ctx); return feedback.update(ctx,data)}
}

async function readData(req, max) {
  if (req.headers['content-type']?.split(';')[0].trim()!=='application/json') fail(415,'请使用 JSON 格式。')
  if (Number(req.headers['content-length'])>max) fail(413,'请求过大。')
  let value
  try {
    if (req.body!==undefined) {
      value = req.body
      if (Buffer.isBuffer(value)) value = value.toString('utf8')
      if (typeof value==='string') value=JSON.parse(value)
      if (Buffer.byteLength(JSON.stringify(value))>max) fail(413,'请求过大。')
    } else {
      const buffers=[]
      let size=0
      for await (const chunk of req) {
        size+=chunk.length
        if (size>max) fail(413,'请求过大。')
        buffers.push(chunk)
      }
      value=JSON.parse(Buffer.concat(buffers).toString('utf8'))
    }
  } catch (err) {
    if (err instanceof auth.RequestError) throw err
    fail(400,'提交的 JSON 有误。')
  }
  if (!value || typeof value!=='object' || Array.isArray(value)) fail(400,'请检查提交内容。')
  return value
}

// 本机按原路径分发，Vercel 也可能把重写参数交给云函数。
function resolveRoute(url,query) {
  if (url.pathname==='/api/handle') {
    const entry = url.searchParams.get('entry') ?? query?.entry
    const route = url.searchParams.get('action') ?? query?.action
    return {entry,route}
  }
  const match = /^\/([^/]+)(?:\/([^/]+))?\/?$/.exec(url.pathname)
  if (!match) fail(404,'没有找到这个接口。')
  return {entry:match[1]==='api' ? undefined : match[1],route:match[2] || 'index.html'}
}

function createHandler({query,adminPassword,adminPath,localOrigin='',getRelease}) {
  return async (req,res) => {
    res.setHeader('Content-Type','application/json; charset=utf-8')
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','no-referrer')
    try {
      const host = req.headers.host
      if (!host || (localOrigin && host!==new URL(localOrigin).host)) fail(403,'请通过本站打开。')
      const origin = localOrigin || 'https://'+host
      const url = new URL(req.url,'http://localhost')
      const {entry,route} = resolveRoute(url,req.query)
      if (typeof route!=='string') fail(404,'没有找到这个接口。')
      let routes = handlers
      if (entry!==undefined) {
        if (!validAdminPath(adminPath) || entry!==adminPath) fail(404,'没有找到这个接口。')
        res.setHeader('X-Robots-Tag','noindex, nofollow')
        if (serveAsset(req,res,route,entry)) return
        routes = adminHandlers
      }
      for (const key of ['status','page','photoId','version']) {
        if (!url.searchParams.has(key) && typeof req.query?.[key]==='string') url.searchParams.set(key,req.query[key])
      }
      const handler = routes[req.method+' '+route]
      if (!handler) fail(404,'没有找到这个接口。')
      if (req.method==='POST' && req.headers.origin!==origin) fail(403,'请从手帖原页面重新打开。')
      const limit = route==='book' ? maxBook : route==='favorite-photo' ? photos.maxRequest : 16384
      const data = req.method==='POST' ? await readData(req,limit) : {}
      const ctx = auth.context(req,res,query,!!localOrigin,adminPassword)
      ctx.fullBook = req.headers['x-walkbook-cancellations']==='1'
      ctx.cancelDeposits = ctx.fullBook && req.headers['x-walkbook-cancel-deposits']==='1'
      ctx.client = {version:req.headers['x-walkbook-version'],build:req.headers['x-walkbook-build']}
      ctx.getRelease = getRelease
      const result = await handler(ctx,data,url.searchParams)
      res.statusCode = 200
      // 只有支持全部归档的读请求才能确认完整性。以后扩展兼容过滤时同步收紧该条件。
      if (ctx.cancelDeposits && result?.account && (result.book || route==='revision')) result.complete=true
      res.end(JSON.stringify(!ctx.cancelDeposits && result?.book ? legacyView(ctx,result) : result))
    } catch (err) {
      if (res.headersSent || res.destroyed) return
      const known = err instanceof auth.RequestError
      // 错误日志不记录请求内容、用户资料、数据库连接串或密钥。
      if (!known) console.error('手帖服务异常',err.code || err.name)
      res.statusCode = known ? err.status : 500
      res.end(JSON.stringify({error:known ? err.message : '暂时无法连接手帖，请稍后重试。'}))
    }
  }
}
module.exports = {createHandler}

