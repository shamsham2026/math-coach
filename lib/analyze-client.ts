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
