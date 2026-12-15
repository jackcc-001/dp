'use strict'

// 打开编辑框和查看档期单独观察，不能拉高保存、制卡等实际操作的留存。
const actions = ['trip', 'schedule', 'bill', 'poster', 'returncard', 'share',
  'trip_create', 'reply_copy', 'reuse', 'month_report', 'favorite']
const starts = ['trip_start', 'poster_start', 'reply_start']
const features = ['open', ...actions, 'schedule_view', ...starts]

// 日期已经按日本当地时间写入。概览只返回汇总，不附带账号明细。
async function overview(query, today) {
  const [summary] = await query(`
    WITH visits AS (
      SELECT day, user_id, bool_or(feature = ANY($2::text[])) AS used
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
      FROM activity WHERE day BETWEEN $1::date - 6 AND $1::date AND feature = ANY($2::text[])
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
  `, [today, actions])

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
    features: actions.map(key => ({
      key,
      users: summary.counts?.[key] ?? 0
    }))
  }
}

// 单独按需查询账号。活动最多保留 35 天，窗口内无记录时不推测最后活跃日。
async function members(query, today, status, page) {
  const perPage = 10
  const [result] = await query(`
    WITH accounts AS (
      SELECT u.username, u.registered_on, max(a.day) AS last_active,
             count(DISTINCT a.day) FILTER (WHERE a.day >= $1::date - 6 AND a.feature = ANY($2::text[])) AS used_week,
             count(DISTINCT a.day) FILTER (WHERE a.day >= $1::date - 29 AND a.feature = ANY($2::text[])) AS used_month
      FROM users u LEFT JOIN activity a ON a.user_id = u.id
        AND a.day BETWEEN $1::date - 34 AND $1::date AND a.day >= u.registered_on
      WHERE u.registered_on <= $1::date
      GROUP BY u.id
    ),
    filtered AS (
      SELECT * FROM accounts
      WHERE $3::text = 'all' OR ($3 = 'new' AND registered_on = $1::date)
        OR ($3 = 'today' AND last_active = $1::date)
        OR ($3 = 'week' AND last_active >= $1::date - 6)
        OR ($3 = 'used' AND used_week > 0)
        OR ($3 = 'repeat' AND used_week >= 2)
    ),
    entries AS (
      SELECT username, to_char(registered_on, 'YYYY-MM-DD') AS "registeredOn",
             to_char(last_active, 'YYYY-MM-DD') AS "lastActive",
             used_week AS "usedWeek", used_month AS "usedMonth"
      FROM filtered
      ORDER BY CASE WHEN $3 IN ('all','new') THEN registered_on ELSE last_active END DESC,
               username ASC
      LIMIT $4 OFFSET $5
    )
    SELECT (SELECT count(*) FROM filtered) AS total, (SELECT json_agg(entries) FROM entries) AS items
  `, [today, actions, status, perPage, (page-1)*perPage])
  const total = Number(result.total)
  return {today, status, page, total, hasMore: page*perPage < total, items: result.items ?? []}
}

// 仅在打开分析时查询。截止昨天，不用未结束的当天推断用户中断操作。
async function analysis(query, today) {
  const [summary] = await query(`
    WITH events AS (
      SELECT day, user_id, feature FROM activity
      WHERE day BETWEEN $1::date - 30 AND $1::date - 1
    ),
    days AS (
      SELECT day, user_id, array_agg(feature) AS events,
             bool_or(feature = ANY($2::text[])) AS used
      FROM events GROUP BY day, user_id
    ),
    newcomers AS (
      SELECT users.id, users.registered_on,
        count(*) FILTER (WHERE days.used AND days.day < users.registered_on + 7) AS first_days,
        count(*) FILTER (WHERE days.used AND days.day >= users.registered_on + 7) AS next_days
      FROM users LEFT JOIN days ON days.user_id = users.id
        AND days.day BETWEEN users.registered_on AND users.registered_on + 13
      WHERE users.registered_on BETWEEN $1::date - 30 AND $1::date - 7
      GROUP BY users.id, users.registered_on
    ),
    first_week AS (
      SELECT count(*) AS eligible, count(*) FILTER (WHERE first_days > 0) AS used,
             count(*) FILTER (WHERE first_days >= 2) AS repeated FROM newcomers
    ),
    second_week AS (
      SELECT count(*) AS eligible, count(*) FILTER (WHERE next_days > 0) AS used,
             count(*) FILTER (WHERE first_days > 0) AS activated,
             count(*) FILTER (WHERE first_days > 0 AND next_days > 0) AS continued
      FROM newcomers WHERE registered_on <= $1::date - 14
    ),
    per_feature AS (
      SELECT feature, user_id, count(*) AS days_used FROM events
      WHERE day >= $1::date - 28 AND (feature = ANY($2::text[]) OR feature = 'schedule_view')
      GROUP BY feature, user_id
    ),
    feature_totals AS (
      SELECT feature, count(*) AS users, count(*) FILTER (WHERE days_used >= 2) AS repeated
      FROM per_feature GROUP BY feature
    ),
    weekly_use AS (
      SELECT user_id, count(DISTINCT (($1::date - 1 - day) / 7)) AS weeks
      FROM days WHERE day >= $1::date - 28 AND used GROUP BY user_id
    ),
    -- 旧版没有新建事件，制卡与新建的交叉分析只纳入新版同日打开并生成的卡。
    journeys AS (
      SELECT user_id,
        min(day) FILTER (WHERE 'poster_start' = ANY(events) AND 'poster' = ANY(events)) AS first_card,
        max(day) FILTER (WHERE 'trip_create' = ANY(events)) AS last_trip
      FROM days WHERE day >= $1::date - 28 GROUP BY user_id
    ),
    cards AS (
      SELECT count(*) AS users,
             count(*) FILTER (WHERE last_trip IS NULL) AS missing,
             count(*) FILTER (WHERE last_trip < first_card) AS earlier,
             count(*) FILTER (WHERE last_trip = first_card) AS same,
             count(*) FILTER (WHERE last_trip > first_card) AS later
      FROM journeys WHERE first_card IS NOT NULL
    ),
    -- 一位用户一周可多次打开。只要其中一天两项都有记录，即计入同日完成。
    attempts AS (
      SELECT user_id, tasks.entry, bool_or(tasks.goal = ANY(events)) AS completed
      FROM days JOIN (VALUES ('trip_start','trip_create'),('poster_start','poster'),('reply_start','reply_copy'))
        AS tasks(entry, goal) ON tasks.entry = ANY(events)
      WHERE day >= $1::date - 7 GROUP BY user_id, tasks.entry
    ),
    results AS (
      SELECT entry, count(*) AS started, count(*) FILTER (WHERE completed) AS completed
      FROM attempts GROUP BY entry
    )
    SELECT (SELECT row_to_json(first_week) FROM first_week) AS first_week,
           (SELECT row_to_json(second_week) FROM second_week) AS second_week,
           (SELECT json_object_agg(feature, row_to_json(feature_totals)) FROM feature_totals) AS counts,
           (SELECT count(*) FROM weekly_use) AS used,
           (SELECT count(*) FROM weekly_use WHERE weeks = 4) AS consistent,
           (SELECT row_to_json(cards) FROM cards) AS cards,
           (SELECT json_object_agg(entry, row_to_json(results)) FROM results) AS steps
  `, [today, actions])

  return {
    today,
    firstWeek: summary.first_week,
    secondWeek: summary.second_week,
    used: Number(summary.used),
    consistent: Number(summary.consistent),
    cards: summary.cards,
    features: [...actions, 'schedule_view'].map(key => ({
      key, users: summary.counts?.[key]?.users ?? 0, repeated: summary.counts?.[key]?.repeated ?? 0
    })),
    steps: starts.map(key => ({
      key, started: summary.steps?.[key]?.started ?? 0, completed: summary.steps?.[key]?.completed ?? 0
    }))
  }
}

module.exports = { features, overview, members, analysis }
