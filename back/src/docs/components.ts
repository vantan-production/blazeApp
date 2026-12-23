// OpenAPI ドキュメントの共通部品（型・ヘルパー・components セクション）
//
// ルート定義そのものからスキーマを自動生成できないため（各ハンドラが parseBody / req.json を
// 直接読んでいるため）、ここでは OpenAPI を手書きする。ただし文字数などの制約値は
// db/schema.ts の VALIDATION_LIMITS を import して参照し、二重管理にならないようにする。

import { VALIDATION_LIMITS } from "../db/schema.js";

export type JsonSchema = Record<string, unknown>;
export type Operation = Record<string, unknown>;
export type PathItem = Record<string, Operation>;
export type Paths = Record<string, PathItem>;

// ヘルパー

// 文字列フィールド（VALIDATION_LIMITS の min / max をそのまま反映する）
export const str = (
  limit: { min?: number; max: number },
  description: string,
): JsonSchema => ({
  type: "string",
  ...(limit.min === undefined ? {} : { minLength: limit.min }),
  maxLength: limit.max,
  description,
});

export const uuidField = (description: string): JsonSchema => ({
  type: "string",
  format: "uuid",
  description,
});

export const dateTimeField = (description: string): JsonSchema => ({
  type: "string",
  format: "date-time",
  description,
});

// application/json のリクエストボディ
export const jsonBody = (schema: JsonSchema): JsonSchema => ({
  required: true,
  content: { "application/json": { schema } },
});

// multipart/form-data のリクエストボディ（画像・動画・ファイルを含む投稿系）
export const formBody = (schema: JsonSchema): JsonSchema => ({
  required: true,
  content: { "multipart/form-data": { schema } },
});

// 200 レスポンス（{ success: true, ... } の形）
export const jsonResponse = (
  description: string,
  properties: Record<string, JsonSchema>,
): JsonSchema => ({
  description,
  content: {
    "application/json": {
      schema: {
        type: "object",
        properties: { success: { type: "boolean", const: true }, ...properties },
      },
    },
  },
});

// 一覧レスポンス（data 配列 + pagination）
export const listResponse = (description: string, itemRef: string): JsonSchema =>
  jsonResponse(description, {
    data: { type: "array", items: { $ref: itemRef } },
    pagination: { $ref: "#/components/schemas/Pagination" },
  });

// 単体レスポンス（data オブジェクト）
export const itemResponse = (description: string, itemRef: string): JsonSchema =>
  jsonResponse(description, { data: { $ref: itemRef } });

// 作成・更新系のレスポンス（message + data）
export const mutationResponse = (description: string, itemRef: string): JsonSchema =>
  jsonResponse(description, {
    message: { type: "string" },
    data: { $ref: itemRef },
  });

// メッセージのみのレスポンス
export const messageResponse = (description: string): JsonSchema =>
  jsonResponse(description, { message: { type: "string" } });

// エラーレスポンス（components.responses への参照）
export const errors = (...names: string[]): Record<string, JsonSchema> =>
  Object.fromEntries(
    names.map((name) => [
      ERROR_STATUS[name] ?? "400",
      { $ref: `#/components/responses/${name}` },
    ]),
  );

const ERROR_STATUS: Record<string, string> = {
  BadRequest: "400",
  Unauthorized: "401",
  Forbidden: "403",
  NotFound: "404",
  Conflict: "409",
  Gone: "410",
  TooManyRequests: "429",
};

// パラメータ

export const pageParam: JsonSchema = {
  name: "page",
  in: "query",
  required: false,
  schema: { type: "integer", minimum: 1, default: 1 },
  description: "ページ番号（1ページ10件固定）",
};

export const pathParam = (name: string, description: string): JsonSchema => ({
  name,
  in: "path",
  required: true,
  schema: { type: "string", format: "uuid" },
  description,
});

// components セクション

const errorResponse = (description: string): JsonSchema => ({
  description,
  content: {
    "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } },
  },
});

export const components: JsonSchema = {
  securitySchemes: {
    // ログイン / 登録時に Set-Cookie される HttpOnly Cookie。
    // ブラウザが自動で送るため、Scalar 上では明示的な入力は不要。
    cookieAuth: {
      type: "apiKey",
      in: "cookie",
      name: "token",
      description:
        "POST /api/admin/login の成功時に発行される HttpOnly Cookie。ブラウザから叩く場合は自動で送信される。",
    },
  },

  responses: {
    BadRequest: errorResponse("リクエスト不正・バリデーションエラー"),
    Unauthorized: errorResponse("未認証（トークンなし・無効・期限切れ）"),
    Forbidden: errorResponse("権限不足（admin / owner 限定のエンドポイント）"),
    NotFound: errorResponse("対象が存在しない"),
    Conflict: errorResponse("重複（メールアドレス・承認済みなど）"),
    Gone: errorResponse("有効期限切れ"),
    TooManyRequests: errorResponse("レートリミット超過"),
  },

  schemas: {
    ErrorResponse: {
      type: "object",
      properties: {
        success: { type: "boolean", const: false },
        errors: {
          description:
            "文字列（単一メッセージ）か、Zod のバリデーション結果を整形した配列のいずれか。",
          oneOf: [
            { type: "string" },
            {
              type: "array",
              items: {
                type: "object",
                properties: {
                  field: { type: "string" },
                  message: { type: "string" },
                },
              },
            },
          ],
        },
      },
    },

    Pagination: {
      type: "object",
      description: "1ページ10件固定のページネーション情報",
      properties: {
        page: { type: "integer" },
        limit: { type: "integer", const: 10 },
        total: { type: "integer" },
        totalPages: { type: "integer" },
      },
    },

    RecentPagination: {
      type: "object",
      description:
        "ページ送りの無い一覧（period=recent）のページネーション情報。全件を1ページで返すため、limit は返した件数になる（0件なら1）",
      properties: {
        page: { type: "integer", const: 1 },
        limit: { type: "integer", minimum: 1 },
        total: { type: "integer" },
        totalPages: { type: "integer" },
      },
    },

    AdminUser: {
      type: "object",
      properties: {
        id: uuidField("ユーザーID"),
        name: { type: "string" },
        email: { type: "string", format: "email" },
        role: { type: "string", enum: ["owner", "admin", "member"] },
        created_at: dateTimeField("作成日時"),
      },
    },

    Document: {
      type: "object",
      description: "関係者限定の配布資料（実体は files テーブルのファイル1件）",
      properties: {
        id: uuidField("資料ID"),
        title: { type: "string" },
        description: { type: ["string", "null"] },
        category: { type: ["string", "null"] },
        admin_id: { type: ["string", "null"], format: "uuid" },
        admin_name: { type: "string", description: "登録者名" },
        file_name: { type: ["string", "null"], description: "ファイル名" },
        has_file: { type: "boolean" },
        created_at: dateTimeField("登録日時"),
        updated_at: dateTimeField("更新日時"),
      },
    },

    NotificationSettings: {
      type: "object",
      description: "ユーザーごとの通知設定（未設定なら既定ですべて true）",
      properties: {
        notice_email: { type: "boolean" },
        survey_email: { type: "boolean" },
        inquiry_email: { type: "boolean" },
      },
    },

    MemberGalleryImage: {
      type: "object",
      description: "関係者向けギャラリーの画像（URLは原本を指す）",
      properties: {
        id: uuidField("画像ID"),
        game_id: { type: ["string", "null"], format: "uuid" },
        consent_status: { type: "string", enum: ["pending", "approved", "rejected"] },
        created_at: dateTimeField("登録日時"),
        admin_name: { type: "string", description: "投稿者名" },
        url: { type: "string", description: "原本の署名付きURL" },
        is_original: {
          type: "boolean",
          description: "退避済みの原本かどうか（モザイク未適用なら false）",
        },
      },
    },

    ConsentRequest: {
      type: "object",
      description: "掲載取り下げ依頼",
      properties: {
        id: uuidField("依頼ID"),
        image_id: uuidField("対象の画像ID"),
        requested_by: uuidField("依頼者のユーザーID"),
        reason: { type: ["string", "null"], description: "依頼理由" },
        status: {
          type: "string",
          enum: ["pending", "accepted", "rejected"],
          description: "pending=未対応 / accepted=取り下げた / rejected=取り下げない",
        },
        handled_by: { type: ["string", "null"], format: "uuid" },
        handled_at: { type: ["string", "null"], format: "date-time" },
        created_at: dateTimeField("依頼日時"),
      },
    },

    ConsentRequestListItem: {
      allOf: [
        { $ref: "#/components/schemas/ConsentRequest" },
        {
          type: "object",
          properties: {
            requester_name: { type: "string" },
            requester_email: { type: ["string", "null"], format: "email" },
            handler_name: { type: ["string", "null"], description: "対応した管理者名" },
            image_url: {
              type: ["string", "null"],
              description: "対象写真の署名付きURL（どの写真かを確認するため）",
            },
            image_consent_status: {
              type: ["string", "null"],
              enum: ["pending", "approved", "rejected", null],
            },
          },
        },
      ],
    },

    Survey: {
      type: "object",
      description: "アンケート／出欠確認",
      properties: {
        id: uuidField("アンケートID"),
        title: { type: "string" },
        body: { type: ["string", "null"], description: "説明文" },
        closes_at: {
          type: ["string", "null"],
          format: "date-time",
          description: "回答締切（null なら締切なし）",
        },
        allow_multiple: { type: "boolean", description: "複数選択を許可するか" },
        admin_id: { type: ["string", "null"], format: "uuid" },
        created_at: dateTimeField("作成日時"),
        updated_at: dateTimeField("更新日時"),
      },
    },

    SurveySummary: {
      allOf: [
        { $ref: "#/components/schemas/Survey" },
        {
          type: "object",
          properties: {
            admin_name: { type: "string", description: "作成者名" },
            is_closed: { type: "boolean", description: "締切を過ぎているか" },
            has_responded: { type: "boolean", description: "自分が回答済みか" },
          },
        },
      ],
    },

    SurveyOption: {
      type: "object",
      description: "アンケートの選択肢",
      properties: {
        id: uuidField("選択肢ID"),
        survey_id: uuidField("アンケートID"),
        label: { type: "string" },
        sort_order: { type: "integer", description: "表示順" },
        created_at: dateTimeField("作成日時"),
      },
    },

    SurveyDetail: {
      allOf: [
        { $ref: "#/components/schemas/Survey" },
        {
          type: "object",
          properties: {
            admin_name: { type: "string" },
            is_closed: { type: "boolean" },
            options: {
              type: "array",
              items: { $ref: "#/components/schemas/SurveyOption" },
            },
            my_response: {
              type: "object",
              description: "自分の回答（未回答なら option_ids が空）",
              properties: {
                option_ids: {
                  type: "array",
                  items: { type: "string", format: "uuid" },
                },
                comment: { type: ["string", "null"] },
              },
            },
          },
        },
      ],
    },

    SurveyParticipant: {
      type: "object",
      description: "アンケートの対象ユーザー",
      properties: {
        id: uuidField("ユーザーID"),
        name: { type: "string" },
        email: { type: "string", format: "email" },
        role: { type: "string", enum: ["owner", "admin", "member"] },
      },
    },

    SurveyResults: {
      type: "object",
      description: "アンケートの集計結果",
      properties: {
        respondent_count: {
          type: "integer",
          description: "回答した実人数（複数選択でも1人は1と数える）",
        },
        options: {
          type: "array",
          items: {
            type: "object",
            properties: {
              option_id: uuidField("選択肢ID"),
              label: { type: "string" },
              sort_order: { type: "integer" },
              count: { type: "integer", description: "票数" },
              voters: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: uuidField("ユーザーID"),
                    name: { type: "string" },
                    email: { type: ["string", "null"], format: "email" },
                  },
                },
              },
            },
          },
        },
        comments: {
          type: "array",
          description: "自由記述（1人1件にまとめたもの）",
          items: {
            type: "object",
            properties: {
              user_id: uuidField("ユーザーID"),
              name: { type: "string" },
              comment: { type: "string" },
            },
          },
        },
      },
    },

    Notice: {
      allOf: [
        { $ref: "#/components/schemas/NewsPost" },
        {
          type: "object",
          description: "関係者限定お知らせ（一覧では自分の既読状態が付く）",
          properties: {
            is_read: { type: "boolean", description: "自分が既読かどうか" },
            read_at: {
              type: ["string", "null"],
              format: "date-time",
              description: "自分が既読にした日時（未読なら null）",
            },
          },
        },
      ],
    },

    NoticeReader: {
      type: "object",
      description: "既読状況に並ぶユーザー（未読側には read_at が無い）",
      properties: {
        id: uuidField("ユーザーID"),
        name: { type: "string" },
        email: { type: "string", format: "email" },
        role: { type: "string", enum: ["owner", "admin", "member"] },
        read_at: { type: "string", format: "date-time" },
      },
    },

    NewsPost: {
      type: "object",
      description:
        "ニュース / メディア情報 / 関係者限定お知らせ（news テーブル。type で分類）",
      properties: {
        id: uuidField("投稿ID"),
        title: { type: "string" },
        body: { type: "string" },
        img: { type: ["string", "null"], description: "画像のS3キー" },
        img_url: {
          type: ["string", "null"],
          description: "画像の署名付きURL（S3キーから都度生成）",
        },
        type: { type: "string", enum: ["news", "media", "notice"] },
        status: {
          type: "string",
          enum: ["draft", "pending", "published"],
          description:
            "公開状態。member の投稿申請は pending で作られ、admin の承認で published になる。公開APIは published のみ返す",
        },
        visibility: {
          type: "string",
          enum: ["public", "member"],
          description:
            "公開範囲。member は関係者限定で、未ログインの一覧・詳細には現れない（type='notice' は常に member）",
        },
        category: { type: ["string", "null"] },
        admin_id: { type: ["string", "null"], format: "uuid" },
        admin_name: {
          type: "string",
          description: "投稿者名（アカウント削除済みの場合は「元管理者」）",
        },
        images: {
          type: "array",
          description: "紐づく画像（詳細取得時のみ）",
          items: { $ref: "#/components/schemas/StoredImage" },
        },
        created_at: dateTimeField("作成日時"),
        updated_at: dateTimeField("更新日時"),
      },
    },

    CategoryCount: {
      type: "object",
      description: "使用頻度の高いカテゴリー（上位5件）",
      properties: {
        category: { type: "string" },
        count: { type: "integer" },
      },
    },

    Inquiry: {
      type: "object",
      properties: {
        id: uuidField("問い合わせID"),
        name: { type: "string" },
        email: { type: ["string", "null"], format: "email" },
        title: { type: "string" },
        body: { type: "string" },
        img: { type: ["string", "null"] },
        img_url: { type: ["string", "null"], description: "画像の署名付きURL" },
        status: {
          type: "string",
          enum: ["pending", "in_progress", "resolved"],
          description: "対応ステータス（未対応 / 対応中 / 対応済み）",
        },
        created_at: dateTimeField("受信日時"),
      },
    },

    Reply: {
      type: "object",
      description: "問い合わせへの返信",
      properties: {
        id: uuidField("返信ID"),
        inquiry_id: uuidField("問い合わせID"),
        admin_id: { type: ["string", "null"], format: "uuid" },
        title: { type: "string" },
        body: { type: "string" },
        img: { type: ["string", "null"] },
        img_url: { type: ["string", "null"], description: "画像の署名付きURL" },
        file: { type: ["string", "null"] },
        file_url: { type: ["string", "null"], description: "ファイルの署名付きURL" },
        admin_name: {
          type: "string",
          description: "返信した管理者名（アカウント削除済みの場合は「元管理者」）",
        },
        mail_sent_at: {
          type: ["string", "null"],
          format: "date-time",
          description:
            "返信メールが問い合わせ元に届いた日時。未送信・送信失敗・メールアドレスなしは null",
        },
        created_at: dateTimeField("返信日時"),
      },
    },

    TrialApplication: {
      type: "object",
      properties: {
        id: uuidField("申し込みID"),
        email: { type: "string", format: "email" },
        trial_date: { type: "string", format: "date" },
        name: { type: "string" },
        furigana: { type: "string" },
        gender: { type: "string", enum: ["male", "female", "other"] },
        birth_date: { type: "string", format: "date" },
        school_name: { type: "string" },
        cram_school: { type: ["string", "null"] },
        phone_number: { type: "string" },
        motivation: {
          type: "string",
          enum: ["flyer", "instagram", "referral", "other"],
        },
        motivation_other: { type: ["string", "null"] },
        referrer_name: { type: ["string", "null"] },
        created_at: dateTimeField("申し込み日時"),
      },
    },

    MatchResult: {
      type: "object",
      properties: {
        id: uuidField("試合結果ID"),
        tournament_name: { type: "string", description: "大会名" },
        tournament_result: {
          type: ["string", "null"],
          description: "大会での成績（例: ベスト8）。未登録なら null",
        },
        tournament_level: {
          type: "string",
          enum: ["national", "tokai", "other"],
          description: "大会の種類（全国大会・東海大会・その他）",
        },
        bracket_img_url: {
          type: ["string", "null"],
          description: "トーナメント表の画像（署名付きURL・1時間有効）。無ければ null",
        },
        prelim_img_url: {
          type: ["string", "null"],
          description: "予選の試合表の画像（署名付きURL・1時間有効）。無ければ null",
        },
        played_on: { type: "string", format: "date", description: "試合日（YYYY-MM-DD）" },
        opponent_name: {
          type: ["string", "null"],
          description: "対戦相手（任意）。無ければ null",
        },
        sets: {
          type: "array",
          description: "セットごとの得点（対戦相手があるときは1〜3セット、無いときは空配列）",
          items: {
            type: "object",
            properties: {
              our_score: { type: "integer", description: "自チームの得点" },
              opponent_score: { type: "integer", description: "相手の得点" },
            },
          },
        },
        admin_id: { type: ["string", "null"], format: "uuid" },
        admin_name: { type: "string", description: "登録した管理者（退会済みは「元管理者」）" },
        created_at: dateTimeField("作成日時"),
        updated_at: dateTimeField("更新日時"),
      },
    },

    TrialNotice: {
      type: "object",
      description: "体験申込者への連絡（送信履歴）。送信に成功した宛先があったときだけ保存される",
      properties: {
        id: uuidField("連絡ID"),
        title: { type: "string" },
        body: { type: "string" },
        recipient_count: {
          type: "integer",
          description: "送信に成功したメールの通数（同じアドレスの申込は1通にまとめた数）",
        },
        admin_id: { type: ["string", "null"], format: "uuid" },
        admin_name: {
          type: "string",
          description: "送信者名（一覧・詳細のみ。削除済みなら「元管理者」）",
        },
        created_at: dateTimeField("送信日時"),
        updated_at: dateTimeField("更新日時"),
      },
    },

    TrialNoticeRecipient: {
      type: "object",
      description: "体験申込者への連絡の宛先（申込1件につき1つ）。name / email / trial_date は送信時点の値",
      properties: {
        application_id: {
          type: ["string", "null"],
          format: "uuid",
          description: "申込ID（履歴詳細では、申込が削除済みなら null）",
        },
        name: { type: "string" },
        email: { type: "string", format: "email" },
        trial_date: { type: "string", format: "date" },
        sent_at: {
          type: "string",
          format: "date-time",
          description: "送信日時（履歴詳細のみ）",
        },
      },
    },

    TrialNoticeCandidate: {
      type: "object",
      description: "送信先に選べる体験申込者",
      properties: {
        id: uuidField("申込ID"),
        name: { type: "string" },
        furigana: { type: "string" },
        email: { type: "string", format: "email" },
        trial_date: { type: "string", format: "date" },
        created_at: dateTimeField("申込日時"),
      },
    },

    Achievement: {
      type: "object",
      properties: {
        id: uuidField("実績ID"),
        title: { type: "string" },
        body: { type: "string" },
        img: { type: ["string", "null"] },
        img_url: { type: ["string", "null"] },
        movie: { type: ["string", "null"] },
        movie_url: { type: ["string", "null"] },
        file: { type: ["string", "null"] },
        file_url: { type: ["string", "null"] },
        admin_id: { type: ["string", "null"], format: "uuid" },
        admin_name: { type: "string" },
        created_at: dateTimeField("作成日時"),
        updated_at: dateTimeField("更新日時"),
      },
    },

    StoredImage: {
      type: "object",
      description: "images テーブルの1件（試合風景は掲載同意ステータスを持つ）",
      properties: {
        id: uuidField("画像ID"),
        path: { type: "string", description: "S3キー" },
        url: { type: ["string", "null"], description: "署名付きURL" },
        consent_status: {
          type: "string",
          enum: ["pending", "approved", "rejected"],
          description: "掲載同意ステータス（未確認 / 同意済み / 拒否）。member 以上にのみ返す",
        },
        is_original: {
          type: "boolean",
          description:
            "url が退避済みの原本を指しているか（member 以上にのみ返す。モザイク未適用なら false）",
        },
        game_id: { type: ["string", "null"], format: "uuid" },
        created_at: dateTimeField("登録日時"),
      },
    },

    MosaicRegion: {
      type: "object",
      description: "モザイク領域（座標は原本のピクセル基準）",
      required: ["x", "y", "width", "height"],
      properties: {
        x: { type: "integer", minimum: 0, description: "左上のX座標" },
        y: { type: "integer", minimum: 0, description: "左上のY座標" },
        width: { type: "integer", minimum: 1, description: "領域の幅" },
        height: { type: "integer", minimum: 1, description: "領域の高さ" },
        pixel_size: {
          type: "integer",
          minimum: 2,
          maximum: 100,
          description: "モザイクの粗さ（1マスのピクセル数）。省略時は 15",
        },
      },
    },

    MosaicState: {
      type: "object",
      description: "画像のモザイク状態（管理者のモザイク編集画面用）",
      properties: {
        id: uuidField("画像ID"),
        url: { type: "string", description: "公開中の画像の署名付きURL（適用中は適用後の画像）" },
        original_url: {
          type: "string",
          description: "編集のベースになる原本の署名付きURL（GET のみ）",
        },
        has_mosaic: { type: "boolean", description: "モザイク適用中か（GET のみ）" },
        mosaic_regions: {
          type: ["array", "null"],
          items: { $ref: "#/components/schemas/MosaicRegion" },
          description: "適用中の領域一覧（未適用なら GET は空配列、DELETE は null）",
        },
      },
    },

    GameImg: {
      type: "object",
      description: "試合風景（1投稿に複数画像）",
      properties: {
        id: uuidField("試合風景ID"),
        img: { type: ["string", "null"] },
        img_url: {
          type: ["string", "null"],
          description:
            "代表画像の署名付きURL（未認証時は掲載同意済みの画像のみが対象）",
        },
        images: { type: "array", items: { $ref: "#/components/schemas/StoredImage" } },
        message: {
          type: ["string", "null"],
          description: "投稿に添えた一言メッセージ（無ければ null）",
        },
        admin_id: { type: ["string", "null"], format: "uuid" },
        admin_name: { type: "string" },
        created_at: dateTimeField("投稿日時"),
      },
    },

    DeletionRequest: {
      type: "object",
      description: "他者アカウント削除リクエスト（owner全員の承認で実行、24時間で失効）",
      properties: {
        id: uuidField("リクエストID"),
        target_user_id: uuidField("削除対象ユーザーID"),
        requested_by: uuidField("リクエストしたownerのID"),
        expires_at: dateTimeField("失効日時"),
        created_at: dateTimeField("作成日時"),
      },
    },
  },
};

// 投稿系で共通して使うフィールド定義（VALIDATION_LIMITS 由来）
export const fields = {
  title: str(VALIDATION_LIMITS.title, "タイトル"),
  body: str(VALIDATION_LIMITS.body, "本文"),
  category: str(VALIDATION_LIMITS.category, "カテゴリー（自由入力・任意）"),
  email: str(VALIDATION_LIMITS.email, "メールアドレス（半角のみ・@は1つ）"),
  password: str(
    VALIDATION_LIMITS.password,
    "パスワード（半角英数字記号。登録時は zxcvbn スコア3以上が必要）",
  ),
  adminName: str(VALIDATION_LIMITS.adminName, "管理者名"),
  visibility: {
    type: "string",
    enum: ["public", "member"],
    description: "公開範囲（既定は public。member は関係者限定）",
  },
  invitationToken: {
    type: "string",
    pattern: "^[0-9a-f]{64}$",
    description: "招待トークン（招待メールのリンクに含まれる64桁のhex）",
  },
  invitationRole: {
    type: "string",
    enum: ["admin", "member"],
    description: "招待時に付与するロール（owner は招待では発行できない）",
  },
  inquiryName: str(VALIDATION_LIMITS.inquiryName, "問い合わせ者の名前"),
  image: { type: "string", format: "binary", description: "画像ファイル（任意）" },
  movie: { type: "string", format: "binary", description: "動画ファイル（任意）" },
  file: { type: "string", format: "binary", description: "添付ファイル（任意）" },
} satisfies Record<string, JsonSchema>;
