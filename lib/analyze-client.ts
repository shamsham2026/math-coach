import { SERVICE_UNAVAILABLE, type AnalyzeResult } from "./analyze-result";

export async function postAnalyzeQuestion(file: File): Promise<AnalyzeResult> {
  const body = new FormData();
  body.append("image", file, file.name || "question.jpg");
  const response = await fetch("/api/analyze-question", { method: "POST", body });
  let data: AnalyzeResult;
  try {
    data = (await response.json()) as AnalyzeResult;
  } catch {
    return { questionText: "", error: SERVICE_UNAVAILABLE, detail: "連不到伺服器。模型沒有執行。" };
  }
  if (!data || typeof data.questionText !== "string") {
    return { questionText: "", error: SERVICE_UNAVAILABLE, detail: "連不到伺服器。模型沒有執行。" };
  }
  if (!response.ok && !data.error) {
    return { questionText: "", error: SERVICE_UNAVAILABLE, detail: "連不到伺服器。模型沒有執行。" };
  }
  return data;
}

/** Typed question: JSON to /api/analyze-text, no photo and no OCR. */
export async function postAnalyzeText(questionText: string): Promise<AnalyzeResult> {
  let response: Response;
  try {
    response = await fetch("/api/analyze-text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionText }),
    });
  } catch {
    return { questionText: "", error: SERVICE_UNAVAILABLE, detail: "連不到伺服器。模型沒有執行。" };
  }
  let data: AnalyzeResult;
  try {
    data = (await response.json()) as AnalyzeResult;
  } catch {
    return { questionText: "", error: SERVICE_UNAVAILABLE, detail: "連不到伺服器。模型沒有執行。" };
  }
  if (!data || typeof data.questionText !== "string") {
    return { questionText: "", error: SERVICE_UNAVAILABLE, detail: "連不到伺服器。模型沒有執行。" };
  }
  if (!response.ok && !data.error) {
    return { questionText: "", error: SERVICE_UNAVAILABLE, detail: "連不到伺服器。模型沒有執行。" };
  }
  return data;
}
