-- AI analysis now runs after the final 「登録する」. NULL = nothing pending (done or never requested).
-- 'analyzing' = running (the browser tab drives video analysis), 'failed' = last run failed.
ALTER TABLE creatives ADD COLUMN analysis_status TEXT;
ALTER TABLE articles ADD COLUMN analysis_status TEXT;
