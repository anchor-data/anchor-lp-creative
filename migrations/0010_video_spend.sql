-- 動画ごとの配信金額（円）。手入力。1位は combinations、2位・3位は combination_videos に持つ。
ALTER TABLE combinations ADD COLUMN video_spend INTEGER;
ALTER TABLE combination_videos ADD COLUMN spend INTEGER;
