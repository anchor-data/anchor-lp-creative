-- 1つの事例（記事LPのVersion）に、動画を最大3本まで紐付ける。
-- 1位の動画は従来どおり combinations.creative_id。2位・3位だけをこの表に持つ（rank = 2 または 3）。
CREATE TABLE combination_videos (
  combination_id TEXT NOT NULL REFERENCES combinations(id),
  creative_id TEXT NOT NULL REFERENCES creatives(id),
  rank INTEGER NOT NULL CHECK (rank IN (2, 3)),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (combination_id, creative_id)
);
CREATE UNIQUE INDEX combination_videos_rank_uq ON combination_videos(combination_id, rank);
CREATE INDEX combination_videos_creative_idx ON combination_videos(creative_id);
