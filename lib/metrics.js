'use strict'

const features = ['open', 'trip', 'schedule', 'bill', 'poster', 'returncard', 'share']

// 日期已经按日本当地时间写入。一次查询只返回汇总，避免把账号或手帖内容带进后台。
async function overview(query, today) {
  const [summary] = await query(`
    WITH visits AS (
      SELECT day, user_id, bool_or(feature <> 'open') AS used
      FROM activity
      WHERE day BETWEEN $1::date - 30 AND $1::date
      GROUP BY day, user_id
    ),
    retention AS (
      SELECT after_days AS "offset", count(users.id) AS eligible,
             count(visits.user_id) AS returned, count(*) FILTER (WHERE visits.used) AS used
      FROM (VALUES (1), (2)) AS targets(after_days)
      -- 注册后对应的观察日必须已经结束。第 2 天与第 3 天分别计算分母。
      LEFT JOIN users ON users.registered_on BETWEEN $1::date - 30 AND $1::date - 1 - after_days
      LEFT JOIN visits ON visits.user_id = users.id AND visits.day = users.registered_on + after_days
      GROUP BY after_days
    ),
    daily_visits AS (
      SELECT day, count(*) AS active, count(*) FILTER (WHERE used) AS used
      FROM visits WHERE day >= $1::date - 13
      GROUP BY day
    ),
    registrations AS (
      SELECT registered_on AS day, count(*) AS registered
      FROM users WHERE registered_on BETWEEN $1::date - 13 AND $1::date
      GROUP BY registered_on
    ),
    trend AS (
      SELECT to_char(calendar.day, 'YYYY-MM-DD') AS day, coalesce(active, 0) AS active,
             coalesce(registered, 0) AS registered, coalesce(daily_visits.used, 0) AS used,
             coalesce(guest_daily.used, 0) AS guests
      FROM (SELECT $1::date - days_ago AS day FROM generate_series(0, 13) AS days_ago) AS calendar
      LEFT JOIN daily_visits USING (day)
      LEFT JOIN registrations USING (day)
      LEFT JOIN guest_daily USING (day)
    ),
    weekly_usage AS (
      SELECT user_id, count(*) AS days_used FROM visits
      WHERE day >= $1::date - 6 AND used GROUP BY user_id
    ),
    feature_counts AS (
      SELECT feature, count(DISTINCT user_id) AS accounts
      FROM activity WHERE day BETWEEN $1::date - 6 AND $1::date AND feature <> 'open'
      GROUP BY feature
    )
    SELECT (SELECT count(*) FROM users) AS total,
           (SELECT count(DISTINCT user_id) FROM visits WHERE day >= $1::date - 6) AS weekly,
           (SELECT count(*) FROM weekly_usage) AS used_week,
           (SELECT count(*) FROM weekly_usage WHERE days_used >= 2) AS repeat_week,
           (SELECT count(*) FROM feedback WHERE status = 'new') AS pending,
           (SELECT json_agg(retention ORDER BY "offset") FROM retention) AS retention,
           (SELECT json_agg(trend ORDER BY day) FROM trend) AS trend,
           (SELECT json_object_agg(feature, accounts) FROM feature_counts) AS counts
  `, [today])

  const latest = summary.trend.at(-1)
  return {
    today,
    total: Number(summary.total),
    activeToday: latest.active,
    newToday: latest.registered,
    activeWeek: Number(summary.weekly),
    usedWeek: Number(summary.used_week),
    repeatWeek: Number(summary.repeat_week),
    pending: Number(summary.pending),
    retention: summary.retention,
    trend: summary.trend,
    features: features.filter(key => key !== 'open').map(key => ({
      key,
      users: summary.counts?.[key] ?? 0
    }))
  }
}

module.exports = { features, overview }
