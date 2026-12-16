// 開発担当への質問のエンドポイント定義（/api/developer-contact）

import { VALIDATION_LIMITS } from "../../db/schema.js";
import { errors, jsonBody, messageResponse, type Paths, str } from "../components.js";

export const developerContactPaths: Paths = {
  "/api/developer-contact": {
    post: {
      tags: ["開発担当への質問"],
      summary: "開発担当に質問を送る（member 以上）",
      description:
        "DEVELOPER_CONTACT_EMAIL の宛先にだけメールで届く。DBには保存しない。質問した人の名前・メールアドレス・ロールを本文に載せ、Reply-To に質問した人のアドレスを入れる。1人1分に1回まで（429）。宛先が未設定なら 503、メールを送れなければ 502。",
      requestBody: jsonBody({
        type: "object",
        required: ["body"],
        properties: { body: str(VALIDATION_LIMITS.body, "質問の内容（改行はそのまま反映される）") },
      }),
      responses: {
        "200": messageResponse("送信成功"),
        ...errors("BadRequest", "Unauthorized", "Forbidden", "TooManyRequests"),
      },
    },
  },
};
