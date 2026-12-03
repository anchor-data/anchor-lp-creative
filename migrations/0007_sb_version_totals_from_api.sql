-- Version × 媒体 の合計（sb_creative_id = '*'）を、パラメータ別の行を足し上げる代わりに
-- Squad beyond の version_summary（日別）をそのまま保存した行から読む。
-- パラメータ別の行は utm_campaign / utm_content / utm_id … のキーごとに同じ配信を重ねて数えるため、
-- 足し上げると配信金額・PV・CV などが数倍に膨らんでいた。
-- 次回の取得（自社実績の毎朝のジョブ／取り込み候補の「最新にする」）で '*' の行が入る。
DROP VIEW sb_metrics_keyed;
CREATE VIEW sb_metrics_keyed AS
SELECT date, sb_version_id, sb_creative_id, media, spend, pv, click, cv, mcv,
       fver, sver, fsver, oar, ctvr, media_imp, media_ctr, fetched_at
FROM sb_metrics_daily;

-- 膨らんだ数値から判定した未処理の候補は、再取得時に作り直す。
DELETE FROM sb_candidates WHERE status = 'open' AND sb_creative_id = '*';
