# 學習小伙伴

香港小學小一至小六，唔明一題就影低張相。小老師讀嗰題，用短問題陪佢諗：見到咩、條題想搵咩、下一步可以做咩。畫面有簡單圖形示範。唔會一開始就講晒答案，亦唔使揀年級、課題、題型或者題庫。相片入面任何小學題都教，唔會用題庫擋題。

## 點用

1. 按「影一題」
2. 拍照或者由相簿揀一張
3. 小老師讀出題目，再用圖同短問題陪你諗。試過幾次，或者按「我想知答案」，先至講你影嗰題嘅答案
4. 跟住做一題同一種做法嘅新題
5. 做對就一句鼓勵，然後拜拜。未做到，或者你想再問，先至再幫你

每句小老師嘅說話、條題，同埋練習題，都可以按「讀俾我聽」。新嘅小老師說話會自動讀出。可以「靜音」，語速可以揀「慢」「中」「快」。讀唔到就顯示「讀不出」，照樣可以打字繼續。

睇唔清相就顯示「再影一次」。模型未有跑（未設定鑰匙，或者服務拒絕）就顯示「而家幫你睇唔到。等陣再試，或者叫大人睇吓。」，下面會多一句畀大人睇。

## 本機執行

需要 Node.js 20 或以上。

```bash
npm install
npm run dev
```

瀏覽器打開 [http://127.0.0.1:3847](http://127.0.0.1:3847)。

其他指令：

```bash
npm test
npm run lint
npm run build
npm start
```

## 讀相同陪諗

有 `GEMINI_API_KEY`（或 `GOOGLE_GENERATIVE_AI_API_KEY`）就直接打 Google Gemini：`POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`，鑰匙放喺 `x-goog-api-key`，唔會寫入網址或正文。預設模型 `gemini-3.5-flash-lite`（2026-10-20 確認有圖像輸入、文字輸出）。可以用 `GEMINI_MODEL` 改。

未設定 Gemini 先至用可選的 OpenAI 相容網關（`AI_GATEWAY_API_KEY` 或 `MATH_VISION_API_KEY`）。預設網關模型 `openai/gpt-4o-mini`，可以用 `AI_GATEWAY_MODEL` 改。

## 託管（GitHub + Cloudflare）

源碼喺 GitHub：https://github.com/shamsham2026/math-coach  
線上跑 Cloudflare Workers（唔再用 Vercel）。

Cloudflare 生產環境要設 secret：`GOOGLE_AI_API_KEY`（或 `GEMINI_API_KEY`）。

```bash
npx wrangler secret put GOOGLE_AI_API_KEY
npm run deploy
```

相片只係送去讀題，唔會寫入 sessionStorage。語速同靜音記喺 localStorage。

## 而家未做

- 帳號、班級、進度儀表
- 年級選單、題型選單、課題選單、題庫練習
- 一次交多題再一起核對
