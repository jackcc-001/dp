-- 【文件】lib/schema.sql 【位置】专用于带路手帖的空白 Neon 数据库
-- 【动作】发布时由构建脚本在事务中初始化。不会清空已有数据。
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE,
  salt text NOT NULL,
  hash text NOT NULL,
  registered_on date NOT NULL,
  book jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS walkbook_joined ON users(registered_on);
CREATE TABLE IF NOT EXISTS sessions (
  digest text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS walkbook_expiry ON sessions(expires_at);
-- JPEG 独立保存，手帖里只放随机编号。最多 100 张在用，额外预留 5 个换图或重试的空间。
CREATE TABLE IF NOT EXISTS favorite_photos (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  photo_id text NOT NULL CHECK (photo_id ~ '^[0-9a-f]{32}$'),
  slot smallint NOT NULL CHECK (slot BETWEEN 1 AND 105),
  image bytea NOT NULL CHECK (octet_length(image) BETWEEN 1 AND 163840),
  expires_at timestamptz DEFAULT now() + interval '24 hours',
  PRIMARY KEY (user_id, photo_id),
  UNIQUE (user_id, slot)
);
CREATE INDEX IF NOT EXISTS walkbook_photo_expiry ON favorite_photos(expires_at) WHERE expires_at IS NOT NULL;
CREATE TABLE IF NOT EXISTS admin_sessions (
  digest text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS activity (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day date NOT NULL,
  feature text NOT NULL,
  PRIMARY KEY (user_id, day, feature)
);
CREATE INDEX IF NOT EXISTS walkbook_activity_day ON activity(day, user_id);
-- 每个登录账号只留最近一次页面版本。早期页面没有发送版本号，保留空值。
CREATE TABLE IF NOT EXISTS client_versions (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  seen_on date NOT NULL,
  version text,
  build text,
  CHECK ((version IS NULL AND build IS NULL) OR
    (version IS NOT NULL AND build IS NOT NULL
     AND version ~ '^(0|[1-9][0-9]{0,4})([.](0|[1-9][0-9]{0,4})){2}$'
     AND build ~ '^[0-9a-f]{20}$'))
);
CREATE INDEX IF NOT EXISTS walkbook_version_day ON client_versions(seen_on);
-- 访客仅做当天去重，次日有新上报时清除旧摘要，日汇总单独保存。
CREATE TABLE IF NOT EXISTS guest_seen (
  day date NOT NULL,
  digest text NOT NULL,
  PRIMARY KEY (day, digest)
);
CREATE TABLE IF NOT EXISTS guest_daily (
  day date PRIMARY KEY,
  used integer NOT NULL
);
CREATE TABLE IF NOT EXISTS feedback (
  id uuid PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('idea','bug','praise','other')),
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 800),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','doing','done')),
  reply text NOT NULL DEFAULT '' CHECK (char_length(reply) <= 500),
  created_at timestamptz(3) NOT NULL DEFAULT current_timestamp,
  updated_at timestamptz(3) NOT NULL DEFAULT current_timestamp
);
CREATE INDEX IF NOT EXISTS walkbook_feedback_member ON feedback(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS walkbook_feedback_status ON feedback(status, created_at DESC);
CREATE INDEX IF NOT EXISTS walkbook_feedback_time ON feedback(created_at DESC);
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket text PRIMARY KEY,
  hits integer NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS walkbook_limit_expiry ON rate_limits(expires_at);

-- migration
-- V3.3 与 V3.4 的约束同名，用新增的 trip_create 区分。仅首次升级时锁表替换约束。
DO $migration$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'activity'::regclass AND conname = 'activity_feature_check'
      AND strpos(pg_get_constraintdef(oid), quote_literal('trip_create')) > 0
  ) THEN
    ALTER TABLE activity DROP CONSTRAINT IF EXISTS activity_feature_check,
      ADD CONSTRAINT activity_feature_check CHECK (feature IN (
        'open','trip','schedule','bill','poster','returncard','share',
        'trip_start','trip_create','poster_start','schedule_view','reply_start',
        'reply_copy','reuse','month_report','favorite'
      ));
  END IF;
END;
$migration$;
