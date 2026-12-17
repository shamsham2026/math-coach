import { analyzeQuestionImage, normalizeMediaType, visionSettings } from "@/lib/vision-server";
import { sealPlan } from "@/lib/seal";
import { VISION_READ_ERROR, type AnalyzeResult } from "@/lib/analyze-result";

const MAX_ENCODED = 16_500_000;

function json(result: AnalyzeResult, status = 200) {
  return Response.json(result, { status });
}

function decodeBase64Image(input: string, mediaTypeHint: string): { bytes: Uint8Array; mediaType: string } | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > MAX_ENCODED) return null;
  const dataUrl = trimmed.match(/^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]+)$/i);
  const mediaType = normalizeMediaType(dataUrl?.[1] ?? mediaTypeHint);
  const payload = (dataUrl?.[2] ?? trimmed).replace(/\s/g, "");
  if (!mediaType || !payload) return null;
  const bytes = Buffer.from(payload, "base64");
  if (bytes.byteLength === 0) return null;
  return { bytes, mediaType };
}

async function imageFromRequest(request: Request): Promise<{ bytes: Uint8Array; mediaType: string } | AnalyzeResult> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("image");
    if (!(file instanceof File)) return { questionText: "", error: VISION_READ_ERROR };
    const byName = /\.heic$/i.test(file.name) ? "image/heic" : /\.heif$/i.test(file.name) ? "image/heif" : "";
    const mediaType = normalizeMediaType(file.type) ?? normalizeMediaType(byName);
    if (!mediaType) return { questionText: "", error: VISION_READ_ERROR, detail: "相片格式唔支援。請用 JPG、PNG、WebP 或 HEIC。" };
    const bytes = new Uint8Array(await file.arrayBuffer());
    return { bytes, mediaType };
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { questionText: "", error: VISION_READ_ERROR };
  }
  if (typeof body !== "object" || body === null) return { questionText: "", error: VISION_READ_ERROR };
  const record = body as Record<string, unknown>;
  const encoded = typeof record.imageBase64 === "string" ? record.imageBase64 : "";
  const hint = typeof record.mediaType === "string" ? record.mediaType : "image/jpeg";
  return decodeBase64Image(encoded, hint) ?? { questionText: "", error: VISION_READ_ERROR };
}

export async function POST(request: Request) {
  const image = await imageFromRequest(request);
  if ("error" in image && !("bytes" in image)) return json(image);
  const file = image as { bytes: Uint8Array; mediaType: string };
  const result = await analyzeQuestionImage({
    bytes: file.bytes,
    mediaType: file.mediaType,
    settings: visionSettings(),
  });
  return json(result.plan ? { ...result, plan: sealPlan(result.plan) } : result);
}
