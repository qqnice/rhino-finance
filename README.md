# 视野环球财经 會員節目網站（第 1–314 期）

靜態網站：入口帳號密碼登入，左側集數清單＋搜尋，右側上方 Google Drive
串流播放器，下方桌面並排、手機分頁顯示繁體中文摘要與整篇逐字稿（含時間戳）。
無後端、無外部 CDN、系統字型。

## 入口登入（加密門）

- 帳號：`qqnice`；密碼由站長保管，不寫在本站任何檔案裡。
- 314 集清單、逐字稿、摘要與 Drive 音檔 ID 全部先 gzip 壓縮、
  再以 AES-256-GCM 加密（金鑰由帳號＋密碼經 PBKDF2-SHA256、
  210,000 次迭代衍生），加密結果以 base64 文字檔存放，
  全站皆為 UTF-8 文字、總量 16 MiB 以內。
  輸入正確帳號密碼後，才在瀏覽器裡用 WebCrypto 解密、
  以 DecompressionStream 解壓顯示（需現代版 Chrome／Safari／Edge／Firefox）；
  帳號或密碼錯誤，資料無法解密、不會洩漏內容。
- 登入後衍生金鑰暫存在瀏覽器 sessionStorage，關閉分頁即失效；
  明文密碼不儲存。
- 保護範圍與限制：沒密碼的人即使抓走網站檔案也讀不了內容；
  但知道密碼的人登入後能看到音檔連結、可轉傳，密碼外流等於門戶洞開。
  改密碼必須用新密碼重新加密全部資料並重新部署，舊密碼隨即失效。

## 檔案結構

- `index.html` — 首頁（含登入畫面）
- `assets/style.css`、`assets/app.js` — 樣式與程式
- `data/meta.json` — 加密參數（salt、迭代次數，不含密碼）
- `data/index.enc.txt` — 加密的 314 集清單（base64 文字）
- `data/ep001.enc.txt` … `data/ep314.enc.txt` — 每集加密資料（base64 文字）
  （標題、摘要 HTML、逐字稿段落、Drive 音檔 ID）

全部相對路徑，可直接丟 GitHub Pages。注意：資料用 `fetch` 讀取，
直接雙擊 `index.html`（`file://`）瀏覽器會擋，須透過 http(s) 開啟；
WebCrypto 也要求 https 或 localhost。

## 本機預覽

```bash
cd website
python3 -m http.server 8000
# 瀏覽器開 http://localhost:8000/，輸入帳號密碼登入
```

## 部署與維護（助理負責）

部署與後續維護由助理透過 GitHub 連接器推送到 repo `qqnice/rhino-finance`
（全站 UTF-8 文字、總量 16 MiB 以內，符合連接器快照推送限制），
站長不需手動操作。GitHub Pages 來源為 `main` 分支根目錄，
網站網址 `https://qqnice.github.io/rhino-finance/`。

新增集數流程（助理執行）：新集逐字稿／摘要完成後，用同一組帳號密碼
把該集資料 gzip＋AES-256-GCM 加密、base64 存成 `data/epNNN.enc.txt`，
同時重新封裝 `data/index.enc.txt`（清單加入新集），推送兩個檔案即可；
舊集檔案不需重推。

## 音檔播放

播放器用 Google Drive preview iframe 串流
（`https://drive.google.com/file/d/<file_id>/preview`），即時聽、不做下載按鈕。
音檔所在 Drive 資料夾已改為「知道連結的人可查看」，登入網站後免登入
Google 帳號即可播放；音檔 ID 藏在加密資料裡，沒密碼拿不到連結。
知道密碼並登入的人仍可取得並轉傳音檔連結，請自行評估。

## 內容提醒

逐字稿由 faster-whisper（whisper-small）自動轉錄，未經人工校對；
專有名詞、數字與英文代號可能有誤，引用前請核對原音檔。
摘要只整理節目內容，不含投資建議。
