// POST /api/inquiry — お客様からの問い合わせ（認証不要・レートリミットあり）

import { z } from "../index.js";
import {
  db,
  inquiry,
  inquiryNameSchema,
  emailSchema,
  titleSchema,
  bodySchema,
  processImageUpload,
  sendInquiryAutoReplyEmail,
} from "../shared/index.js";
import { notifyStaffOfInquiry } from "../notification/index.js";
import type { Context } from "hono";

export const create = async (c: Context) => {
  const body = await c.req.parseBody();

  const schema = z.object({
    name: inquiryNameSchema,
    email: emailSchema,
    title: titleSchema,
    body: bodySchema,
  });

  const result = schema.safeParse({
    name: body["name"],
    email: body["email"],
    title: body["title"],
    body: body["body"],
  });

  if (!result.success) {
    return c.json(
      {
        success: false,
        errors: result.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      },
      400,
    );
  }

  const name = result.data.name;
  const email = result.data.email;
  const title = result.data.title;
  const bodyText = result.data.body;

  // 画像の処理（任意）
  let imgPath: string | null = null;
  const imageFile = body["image"];

  if (imageFile && imageFile instanceof File) {
    const tempId = crypto.randomUUID();
    const imageResult = await processImageUpload(imageFile, `inquiry/${tempId}`);
    if (!imageResult.success) {
      return c.json({ success: false, errors: imageResult.error }, imageResult.status);
    }
    imgPath = imageResult.path;
  }

  // status はDB側のデフォルト（'pending' = 未対応）が入る
  const inserted = await db
    .insert(inquiry)
    .values({ name, email, title, body: bodyText, img: imgPath })
    .returning();

  // 自動返信メール（送信に失敗しても問い合わせ自体は成功扱いにする）
  try {
    await sendInquiryAutoReplyEmail({ email, name, title, body: bodyText });
  } catch (e) {
    console.error("[inquiry] 自動返信メール送信失敗:", e);
  }

  // 管理者への新着通知（待たずに送る。失敗しても問い合わせ自体は成功扱い）
  if (inserted[0]) {
    notifyStaffOfInquiry({ id: inserted[0].id, name, title });
  }

  return c.json({ success: true, message: "問い合わせを送信しました。", data: inserted[0] }, 200);
};
