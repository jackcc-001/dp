
'use strict'
const {randomUUID} = require('node:crypto')
const {fail,requireUser,throttle} = require('./auth')
const statuses = ['new','doing','done']
const categories = ['idea','bug','praise','other']
const fields = `id, category, message, status, reply, created_at AS "createdAt", updated_at AS "updatedAt"`

async function submit(ctx, data) {
  const message = typeof data.message==='string' ? data.message.trim() : ''
  if (!categories.includes(data.category) || !message || message.length>800 || message.includes('\0')) {
    fail(400,'请选择反馈类型，内容请写 1 到 800 个字。')
  }
  if (data.member===true && !ctx.sid) fail(401,'登录已过期，请重新登录后再提交。')
  if (data.member===false && ctx.sid) fail(409,'账号状态已改变，请刷新后重试。')
  const member = ctx.sid ? await requireUser(ctx) : null
  await throttle(ctx,'feedback',8,10)
  await ctx.query('INSERT INTO feedback(id,user_id,category,message) VALUES ($1,$2,$3,$4)',
    [randomUUID(),member,data.category,message])
  return {ok:true,member:!!member}
}
async function mine(ctx) {
  const id = await requireUser(ctx)
  const items = await ctx.query(`SELECT ${fields} FROM feedback
    WHERE user_id=$1 ORDER BY created_at DESC, id DESC LIMIT 20`,[id])
  return {items}
}
async function list(ctx, params) {
  const status = params.get('status') || 'all'
  const page = Number(params.get('page') || 1)
  if ((status!=='all' && !statuses.includes(status)) || !Number.isInteger(page) || page<1 || page>1000000) {
    fail(400,'请检查筛选条件和页码。')
  }
  const perPage = 10
  const rows = await ctx.query(`SELECT ${fields}, (user_id IS NOT NULL) AS member FROM feedback
    WHERE ($1='all' OR status=$1) ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
    [status, perPage+1, (page-1)*perPage])
  return {items:rows.slice(0,perPage),page,hasMore:rows.length>perPage}
}
async function update(ctx, data) {
  const {id,status,updatedAt} = data
  const reply = typeof data.reply==='string' ? data.reply.trim() : null
  if (typeof id!=='string' || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id) ||
      !statuses.includes(status) || typeof updatedAt!=='string' || !Number.isFinite(Date.parse(updatedAt)) ||
      reply===null || reply.length>500 || reply.includes('\0')) {
    fail(400,'请核对反馈状态，回复不能超过 500 字。')
  }
  const [result] = await ctx.query(`UPDATE feedback SET status=$2,
    reply=CASE WHEN user_id IS NULL THEN '' ELSE $3 END,
    updated_at=GREATEST(current_timestamp, updated_at + interval '1 millisecond')
    WHERE id=$1 AND updated_at=$4::timestamptz RETURNING id`,[id,status,reply,new Date(updatedAt).toISOString()])
  if (!result) fail(409,'反馈已变化，请刷新后重试。')
  return {ok:true}
}
module.exports = {submit,mine,list,update}

