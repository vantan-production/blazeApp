// 試合結果API（7エンドポイント）
//
// GET    /api/match-results     — 一覧（誰でも。試合日の新しい順。?level=major / ?period=recent で絞り込み）
// GET    /api/match-results/:id — 詳細（誰でも）
// POST   /api/match-results     — 作成（admin 以上）
// PATCH  /api/match-results/:id — 更新（admin 以上）
// DELETE /api/match-results/:id — 削除（admin 以上）
// POST   /api/match-results/:id/images/:kind — トーナメント表（bracket）・予選の試合表（prelim）の画像を登録・差し替え（admin 以上）
// DELETE /api/match-results/:id/images/:kind — 画像だけを外す（admin 以上）

import { authToken, createCrudRouter, requireAdmin } from "../shared/index.js";
import { create, getAll, getById, uploadImage, remove, removeImage, update } from "./handlers.js";

const app = createCrudRouter({
  basePath: "/api/match-results",
  getAll,
  getById,
  create,
  update,
  remove,
});

const IMAGE_PATH = "/api/match-results/:id/images/:kind";
app.post(IMAGE_PATH, authToken, requireAdmin, (c) => uploadImage(c));
app.delete(IMAGE_PATH, authToken, requireAdmin, (c) => removeImage(c));

export default app;
