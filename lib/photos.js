'use strict'
const {fail, requireUser, throttle} = require('./auth')

const prefix = 'data:image/jpeg;base64,'
const maxBytes = 160 * 1024
const maxRequest = 4 * Math.ceil(maxBytes / 3) + 1024
const validId = id => typeof id==='string' && /^[a-f0-9]{32}$/.test(id)

// 检查浏览器压缩后的 JPEG 分段、尺寸及结束标记。服务端不解码像素。
function jpeg(bytes) {
  if (bytes[0]!==0xff || bytes[1]!==0xd8) return false
  let frame=false, scan=false, quant=false, huffman=false
  let at=2
  while (at<bytes.length) {
    if (bytes[at++]!==0xff) return false
    while (bytes[at]===0xff) at++
    const marker=bytes[at++]
    if (marker===0xd9) return scan && at===bytes.length
    if (at+2>bytes.length) return false
    const size=bytes.readUInt16BE(at)
    if (size<2 || at+size>bytes.length) return false
    if (marker===0xc0 || marker===0xc1 || marker===0xc2) {
      if (frame || size<11 || bytes[at+2]!==8 || size!==8+3*bytes[at+7]) return false
      const height=bytes.readUInt16BE(at+3), width=bytes.readUInt16BE(at+5)
      if (!width || !height || Math.max(width,height)>2048) return false
      frame=true
    } else if (marker===0xdb) quant=size>=67
    else if (marker===0xc4) huffman=size>=20
    else if (marker===0xda) {
      if (!frame || !quant || !huffman || size<8 || size!==6+2*bytes[at+2]) return false
      scan=true
    } else if (!(marker>=0xe0 && marker<=0xef) && marker!==0xdd && marker!==0xfe) return false
    at+=size
    if (marker===0xda) {
      const start=at
      while (at<bytes.length) {
        if (bytes[at]!==0xff) at++
        else if (bytes[at+1]===0 || (bytes[at+1]>=0xd0 && bytes[at+1]<=0xd7)) at+=2
        else break
      }
      if (at===start) return false
    }
  }
  return false
}

async function upload(ctx,data) {
  const user=await requireUser(ctx)
  const {account,photoId,image}=data
  if (Object.keys(data).length!==3 || typeof account!=='string' || !validId(photoId) ||
      typeof image!=='string' || !image.startsWith(prefix)) fail(400,'请选择压缩后的 JPEG 照片。')
  const encoded=image.slice(prefix.length)
  const bytes=Buffer.from(encoded,'base64')
  if (bytes.length>maxBytes) fail(413,'照片压缩后不能超过 160 KB。')
  if (bytes.toString('base64')!==encoded || !jpeg(bytes)) fail(400,'照片格式或尺寸有误，请重新选择照片。')
  await throttle(ctx,'favorite-photo',120)
  await ctx.query('DELETE FROM favorite_photos WHERE expires_at<=now()')
  // 数据库的唯一位置约束限制并发上传总数。碰到并发占位就重试，不覆盖已有照片。
  for (let attempt=0;attempt<3;attempt++) {
    const [result]=await ctx.query(`
      WITH owner AS (
        SELECT u.id FROM users u JOIN sessions s ON s.user_id=u.id
        WHERE u.id=$1 AND u.username=$2 AND s.digest=$3 AND s.expires_at>now()
      ), existing AS (
        SELECT p.image=decode($5,'base64') AS matches
        FROM favorite_photos p JOIN owner ON owner.id=p.user_id WHERE p.photo_id=$4
      ), available AS (
        SELECT n FROM generate_series(1,105) n WHERE NOT EXISTS (
          SELECT 1 FROM favorite_photos WHERE user_id=$1 AND slot=n
        ) ORDER BY random() LIMIT 1
      ), added AS (
        INSERT INTO favorite_photos(user_id,photo_id,slot,image)
          SELECT owner.id,$4,n,decode($5,'base64') FROM owner,available
          WHERE NOT EXISTS(SELECT 1 FROM existing)
          ON CONFLICT DO NOTHING RETURNING photo_id
      )
      SELECT EXISTS(SELECT 1 FROM owner) AS authorized, (SELECT matches FROM existing) AS matches,
             EXISTS(SELECT 1 FROM available) AS available, EXISTS(SELECT 1 FROM added) AS added`,
    [user,account,ctx.sid,photoId,encoded])
    if (!result.authorized) fail(409,'账号已切换，请核对后再上传照片。')
    if (result.matches || result.added) return {photoId}
    if (result.matches===false) fail(409,'照片编号已使用，请重新选择照片。')
    if (!result.available) fail(409,'照片空间已满。请移除不需要的照片，或稍后再试。')
  }
  fail(409,'其他照片正在保存，请稍后重试。')
}

async function read(ctx,data,params) {
  const user=await requireUser(ctx)
  const photoId=params.get('photoId')
  if (!validId(photoId) || params.getAll('photoId').length!==1) fail(400,'请核对照片编号。')
  const [photo]=await ctx.query(`
    SELECT encode(p.image,'base64') AS image
    FROM favorite_photos p JOIN users u ON u.id=p.user_id
    WHERE p.user_id=$1 AND p.photo_id=$2 AND p.expires_at IS NULL AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(u.book->'favorites') item
      WHERE item->'details'->>'photoId'=$2
    )`,[user,photoId])
  if (!photo) fail(404,'这张照片暂时不可用。')
  return {image:prefix+photo.image.replace(/\n/g,'')}
}

// 同一条 SQL 锁定账号和引用。已归档的单据要原样保留，唯一例外是待协商定金的首次确认。
// Book.read 已核对退、留总额和币种精度。将最终确认还原成待协商副本参与比较，
// 因此既不能借机改原账，也不能撤回或重复修改确认结果。
async function save(ctx,data,book,json) {
  const ids=book.favorites.map(item=>item.details?.photoId).filter(Boolean)
  if (ids.length>100) fail(409,'每个账号最多保存 100 张收藏照片。请先移除不需要的照片。')
  if (new Set(ids).size!==ids.length || !ids.every(validId)) fail(400,'请给每个收藏单独选择一张照片。')
  const [result]=await ctx.query(`
    WITH archived AS (
      SELECT trip FROM jsonb_array_elements($1::jsonb->'trips') AS trip WHERE trip->>'cancelled'='true'
    ), owner AS (
      SELECT u.id FROM users u JOIN sessions s ON s.user_id=u.id
      WHERE s.digest=$2 AND s.expires_at>now() AND u.username=$3 AND u.revision=$4
        AND NOT EXISTS (
          SELECT trip FROM jsonb_array_elements(u.book->'trips') AS trip WHERE trip->>'cancelled'='true'
          EXCEPT (
            SELECT trip FROM archived
            UNION ALL
            SELECT jsonb_set(trip,'{cancelDeposit}','{"pending":true}'::jsonb) FROM archived
              WHERE $6::boolean AND trip->'cancelDeposit' ? 'retained'
          )
        )
      FOR UPDATE OF u
    ), owned AS (
      SELECT p.photo_id FROM favorite_photos p JOIN owner ON owner.id=p.user_id
      WHERE p.photo_id=ANY($5::text[]) AND (p.expires_at IS NULL OR p.expires_at>now())
      FOR UPDATE OF p
    ), saved AS (
      UPDATE users u SET book=$1::jsonb, revision=revision+1 FROM owner
      WHERE u.id=owner.id AND u.revision=$4 AND (SELECT count(*) FROM owned)=cardinality($5::text[])
      RETURNING u.id,u.revision
    ), confirmed AS (
      UPDATE favorite_photos p SET expires_at=NULL FROM saved
      WHERE p.user_id=saved.id AND p.photo_id=ANY($5::text[]) AND p.expires_at IS NOT NULL
    ), removed AS (
      DELETE FROM favorite_photos p USING saved
      WHERE p.user_id=saved.id AND NOT (p.photo_id=ANY($5::text[]))
        AND (p.expires_at IS NULL OR p.expires_at<=now())
    )
    SELECT (SELECT revision FROM saved) AS revision, EXISTS(SELECT 1 FROM owner) AS authorized`,
  [json,ctx.sid,data.account,data.revision,ids,ctx.cancelDeposits && data.cancellations===1])
  if (result.revision!=null) return {revision:result.revision}
  if (result.authorized) fail(409,'收藏照片缺失或上传已过期。请先备份，再重新选择照片。')
  const user=await requireUser(ctx)
  // 新页写入成功但响应中断时，重试同一份内容无需再升版。任何实际差异仍按冲突处理。
  if (data.placeDetails===1) {
    const [same]=await ctx.query(`
      SELECT revision FROM users WHERE id=$1 AND username=$2 AND revision=$3 AND book=$4::jsonb`,
    [user,data.account,data.revision+1,json])
    if (same) return same
  }
  fail(409,'手帖已在别处修改或切换了账号。请先导出本页备份再刷新。')
}

module.exports={upload,read,save,maxRequest}
