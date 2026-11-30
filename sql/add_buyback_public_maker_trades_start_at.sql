INSERT INTO config (key, value, "desc", is_admin_editable)
VALUES (
  'BUYBACK_PUBLIC_MAKER_TRADES_START_AT',
  EXTRACT(
    EPOCH FROM (
      date_trunc('day', now() AT TIME ZONE 'Asia/Shanghai')
      AT TIME ZONE 'Asia/Shanghai'
    )
  )::bigint::text,
  '用户端公开做市商买入记录的起始时间，秒级时间戳；默认部署当天北京时间00:00',
  true
)
ON CONFLICT (key) DO NOTHING;
