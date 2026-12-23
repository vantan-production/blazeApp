// 試合結果のエンドポイント定義（/api/match-results）

import {
  errors,
  fields as commonFields,
  formBody,
  itemResponse,
  jsonBody,
  jsonResponse,
  messageResponse,
  mutationResponse,
  pageParam,
  pathParam,
  str,
  type Paths,
} from "../components.js";
import { TOURNAMENT_LEVELS, VALIDATION_LIMITS } from "../../db/schema.js";

const TAG = "試合結果";
const ITEM = "#/components/schemas/MatchResult";

const score = (description: string) => ({
  type: "integer",
  minimum: VALIDATION_LIMITS.score.min,
  maximum: VALIDATION_LIMITS.score.max,
  description,
});

const fields = {
  tournament_name: str(VALIDATION_LIMITS.tournamentName, "大会名"),
  tournament_result: {
    ...str(VALIDATION_LIMITS.tournamentResult, "大会での成績（任意。例: ベスト8）"),
    type: ["string", "null"],
  },
  tournament_level: {
    type: "string",
    enum: [...TOURNAMENT_LEVELS],
    description: "大会の種類（national 全国大会 / tokai 東海大会 / other その他。省略は other）",
  },
  played_on: { type: "string", format: "date", description: "試合日（YYYY-MM-DD）" },
  opponent_name: {
    ...str(VALIDATION_LIMITS.opponentName, "対戦相手（任意。決勝・3位決定戦など載せたい試合があるときだけ）"),
    type: ["string", "null"],
  },
  sets: {
    type: "array",
    maxItems: VALIDATION_LIMITS.matchSets.max,
    description:
      "セットごとの得点。対戦相手があるときは1〜3セット必須、無いときは空配列（省略可）",
    items: {
      type: "object",
      required: ["our_score", "opponent_score"],
      properties: {
        our_score: score("自チームの得点"),
        opponent_score: score("相手の得点"),
      },
    },
  },
};

const kindParam = {
  name: "kind",
  in: "path",
  required: true,
  schema: { type: "string", enum: ["bracket", "prelim"] },
  description: "bracket トーナメント表 / prelim 予選の試合表",
};

export const matchResultPaths: Paths = {
  "/api/match-results": {
    get: {
      tags: [TAG],
      summary: "試合結果一覧",
      description:
        "認証不要。試合日の新しい順（同じ日は登録の新しい順）・1ページ10件。公開サイトは先頭の1件を「前回の試合結果」に使う。",
      security: [],
      parameters: [
        pageParam,
        {
          name: "level",
          in: "query",
          schema: { type: "string", enum: ["major"] },
          description: "major なら全国大会・東海大会だけを、全国大会を先にして返す",
        },
        {
          name: "period",
          in: "query",
          schema: { type: "string", enum: ["recent"] },
          description:
            "recent なら過去1年分を返す（5件に満たなければ、さかのぼって5件まで補う）。page・level は無視する",
        },
      ],
      responses: {
        "200": jsonResponse("取得成功", {
          data: { type: "array", items: { $ref: ITEM } },
          pagination: {
            description: "通常は Pagination、period=recent のときは RecentPagination",
            anyOf: [
              { $ref: "#/components/schemas/Pagination" },
              { $ref: "#/components/schemas/RecentPagination" },
            ],
          },
        }),
      },
    },
    post: {
      tags: [TAG],
      summary: "試合結果を登録（admin 以上）",
      description:
        "tournament_result は省略・空文字なら「成績なし」（null）になる。opponent_name を省略・空文字・null にすると対戦相手なし（sets は空）。対戦相手を入れたときは sets に1〜3セットの得点が必要。",
      requestBody: jsonBody({
        type: "object",
        required: [
          "tournament_name",
          "played_on",
        ],
        properties: fields,
      }),
      responses: {
        "200": mutationResponse("登録成功", ITEM),
        ...errors("BadRequest", "Unauthorized", "Forbidden"),
      },
    },
  },

  "/api/match-results/{id}": {
    get: {
      tags: [TAG],
      summary: "試合結果の詳細",
      description: "認証不要。",
      security: [],
      parameters: [pathParam("id", "試合結果ID")],
      responses: {
        "200": itemResponse("取得成功", ITEM),
        ...errors("NotFound"),
      },
    },
    patch: {
      tags: [TAG],
      summary: "試合結果を更新（admin 以上）",
      description:
        "送信したフィールドのみ更新する。tournament_result に null か空文字を送ると成績を消せる。opponent_name と sets は組み合わせで意味を持つため、変えるときは両方を送る。",
      parameters: [pathParam("id", "試合結果ID")],
      requestBody: jsonBody({ type: "object", properties: fields }),
      responses: {
        "200": mutationResponse("更新成功", ITEM),
        ...errors("BadRequest", "Unauthorized", "Forbidden", "NotFound"),
      },
    },
    delete: {
      tags: [TAG],
      summary: "試合結果を削除（admin 以上）",
      parameters: [pathParam("id", "試合結果ID")],
      responses: {
        "200": messageResponse("削除成功"),
        ...errors("Unauthorized", "Forbidden", "NotFound"),
      },
    },
  },

  "/api/match-results/{id}/images/{kind}": {
    post: {
      tags: [TAG],
      summary: "トーナメント表・予選の試合表の画像を登録・差し替え（admin 以上）",
      description: "すでに画像があれば差し替え、前の画像は消す。",
      parameters: [pathParam("id", "試合結果ID"), kindParam],
      requestBody: formBody({
        type: "object",
        required: ["image"],
        properties: { image: { ...commonFields.image, description: "画像ファイル" } },
      }),
      responses: {
        "200": mutationResponse("登録成功", ITEM),
        ...errors("BadRequest", "Unauthorized", "Forbidden", "NotFound"),
      },
    },
    delete: {
      tags: [TAG],
      summary: "トーナメント表・予選の試合表の画像を外す（admin 以上）",
      parameters: [pathParam("id", "試合結果ID"), kindParam],
      responses: {
        "200": mutationResponse("削除成功", ITEM),
        ...errors("Unauthorized", "Forbidden", "NotFound"),
      },
    },
  },
};
