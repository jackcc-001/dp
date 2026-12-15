
'use strict'
const crypto = require('node:crypto')
const scrypt = require('node:util').promisify(crypto.scrypt)
const Book = require('../public/book.js')
const userTTL = 7 * 86400
const adminTTL = 4 * 3600
let hashing = 0

class RequestError extends Error {
  constructor(status, message) { super(message); this.status = status }
}
function fail(status, message) { throw new RequestError(status,message) }
function sha(value) { return crypto.createHash('sha256').update(value).digest('hex') }
function adminReady(password) {
  return typeof password === 'string' && password.trim() === password && password.length >= 24 && password.length <= 128
}
function context(req, res, query, local, password) {
  const prefix = local ? 'local_walkbook_' : '__Host-walkbook_'
  const cookies = (req.headers.cookie || '').split(';').map(item => item.trim())
  function getCookie(name) {
    const value = cookies.find(item => item.startsWith(prefix+name+'='))?.split('=')[1]
    return /^[a-f0-9]{64}$/.test(value || '') ? value : ''
  }
  function setCookie(name, token) {
    const ttl = name==='admin' ? adminTTL : userTTL
    res.setHeader('Set-Cookie',prefix+name+'='+token+'; HttpOnly; Path=/; SameSite=Lax; Max-Age='+(token ? ttl : 0)+(local ? '' : '; Secure'))
  }
  const token = getCookie('user')
  const adminToken = getCookie('admin')
  function adminDigest(value) {
    return crypto.createHmac('sha256',password || '').update(value).digest('hex')
  }
  // 不把原始 IP 存到表中。时间窗进入散列，过期的限流条目在下次请求时清除。
  const address = local ? 'local' : String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim()
  const now = new Date()
  const today = new Date(now.getTime()+9*3600000).toISOString().slice(0,10)
  return {query, password, today, setCookie, adminDigest, address,
    sid:token ? sha(token) : '', adminSid:adminToken ? adminDigest(adminToken) : ''}
}

async function throttle(ctx, purpose, limit, minutes = 1) {
  const duration = minutes * 60000
  const bucket = sha([purpose,ctx.address,Math.floor(Date.now()/duration)].join('/'))
  const [entry] = await ctx.query(`
    WITH cleanup AS (DELETE FROM rate_limits WHERE expires_at <= now())
    INSERT INTO rate_limits(bucket,hits,expires_at) VALUES ($1,1,now() + $2::int * interval '1 minute')
    ON CONFLICT (bucket) DO UPDATE SET hits = rate_limits.hits + 1 RETURNING hits`,[bucket,minutes])
  if (entry.hits>limit) fail(429,'操作有些频繁，请稍后再试。')
}

async function signIn(ctx, data, register) {
  const username = typeof data.username==='string' ? data.username.trim().normalize('NFKC').toLowerCase() : ''
  const password = data.password
  if (!/^[\p{L}\p{N}_.-]{3,32}$/u.test(username) || typeof password!=='string' || password.length<12 || password.length>128) {
    fail(400,'用户名请用 3 到 32 个汉字、字母、数字、点、横线或下划线。密码长度为 12 到 128 位。')
  }
  await throttle(ctx,register ? 'register' : 'login',register ? 6 : 15)
  const [current] = register ? [] : await ctx.query('SELECT id, salt, hash FROM users WHERE username=$1',[username])
  const salt = current?.salt || crypto.randomBytes(16).toString('hex')
  if (hashing>=3) fail(429,'现在登录的人较多，请稍后再试。')
  hashing++
  let hash
  try { hash = await scrypt(password,salt,64,{N:131072,r:8,p:1,maxmem:256*1024*1024}) }
  finally { hashing-- }
  if (!register && (!current || !crypto.timingSafeEqual(hash,Buffer.from(current.hash,'hex')))) {
    fail(401,'用户名或密码不正确。')
  }
  const token = crypto.randomBytes(32).toString('hex')
  // 注册、换发会话和记录登录当天活跃在同一条 SQL 中执行，注册重名时不改变旧会话。
  const params = [sha(token),ctx.sid,ctx.today,userTTL,current?.id || crypto.randomUUID()]
  const accountSQL = register
    ? `INSERT INTO users(id,username,salt,hash,registered_on,book)
       VALUES ($5,$6,$7,$8,$3::date,$9::jsonb) ON CONFLICT(username) DO NOTHING
       RETURNING id, username, book, revision`
    : 'SELECT id, username, book, revision FROM users WHERE id=$5'
  if (register) params.push(username,salt,hash.toString('hex'),JSON.stringify(Book.blank()))
  const [result] = await ctx.query(`
    WITH member AS (${accountSQL}),
    trimmed AS (DELETE FROM activity WHERE day < $3::date - 34),
    revoked AS (DELETE FROM sessions WHERE expires_at<=now() OR (digest=$2 AND EXISTS (SELECT 1 FROM member))),
    issued AS (INSERT INTO sessions(digest,user_id,expires_at)
      SELECT $1,id,now() + $4::int * interval '1 second' FROM member),
    seen AS (INSERT INTO activity(user_id,day,feature)
      SELECT id,$3::date,'open' FROM member ON CONFLICT DO NOTHING)
    SELECT username AS account, book, revision FROM member`,params)
  if (!result) fail(409,'用户名已有人使用，请换一个。')
  ctx.setCookie('user',token)
  return result
}
async function session(ctx) {
  if (!ctx.sid) return {account:null}
  const [user] = await ctx.query(`SELECT u.username AS account,u.book,u.revision FROM sessions s
    JOIN users u ON u.id=s.user_id WHERE s.digest=$1 AND s.expires_at>now()`,[ctx.sid])
  if (!user) ctx.setCookie('user','')
  return user || {account:null}
}
async function requireUser(ctx) {
  const [user] = ctx.sid ? await ctx.query('SELECT user_id FROM sessions WHERE digest=$1 AND expires_at>now()',[ctx.sid]) : []
  if (!user) fail(401,'登录已过期，请重新登录。')
  return user.user_id
}
async function signOut(ctx, admin) {
  if (admin) {
    if (ctx.adminSid) await ctx.query('DELETE FROM admin_sessions WHERE digest=$1',[ctx.adminSid])
  } else if (ctx.sid) await ctx.query('DELETE FROM sessions WHERE digest=$1',[ctx.sid])
  ctx.setCookie(admin ? 'admin' : 'user','')
  return {ok:true,account:null}
}

function configured(ctx) {
  if (!adminReady(ctx.password)) fail(503,'后台尚未启用，请检查服务器上的 ADMIN_PASSWORD 配置。')
}
async function loginAdmin(ctx, data) {
  configured(ctx)
  await throttle(ctx,'admin',6,5)
  const supplied = typeof data.password==='string' ? data.password : ''
  if (!crypto.timingSafeEqual(Buffer.from(sha(supplied),'hex'),Buffer.from(sha(ctx.password),'hex'))) {
    fail(401,'管理密码不正确。')
  }
  const token = crypto.randomBytes(32).toString('hex')
  await ctx.query(`WITH revoked AS (DELETE FROM admin_sessions WHERE digest=$1 OR expires_at<=now())
    INSERT INTO admin_sessions(digest,expires_at) VALUES ($2, now() + $3::int * interval '1 second')`,
    [ctx.adminSid,ctx.adminDigest(token),adminTTL])
  ctx.setCookie('admin',token)
  return {ok:true}
}
async function requireAdmin(ctx) {
  configured(ctx)
  const [found] = ctx.adminSid ? await ctx.query('SELECT 1 FROM admin_sessions WHERE digest=$1 AND expires_at>now()',[ctx.adminSid]) : []
  if (!found) fail(401,'请先登录运营后台。')
}

module.exports = {RequestError,fail,adminReady,context,throttle,signIn,session,requireUser,signOut,loginAdmin,requireAdmin}

