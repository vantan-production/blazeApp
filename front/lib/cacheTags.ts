// fetch のキャッシュに付けるタグ。管理画面で内容を変えたときに、このタグで公開ページのキャッシュを捨てる

/** 試合結果（GET /api/match-results）。公開ページの「前回の試合結果」で使う */
export const MATCH_RESULTS_CACHE_TAG = "match-results";

/** 試合風景（GET /api/gameImg）。公開ページの試合風景と、トップの活動写真で使う */
export const MATCH_PHOTOS_CACHE_TAG = "match-photos";
