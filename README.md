# 好日客語｜每日 3 分鐘

給台灣上班族使用的客語微學習 Web App 示範，採手機優先 RWD 設計，讓使用者在通勤或短暫休息時練習一個生活句型。

## 專案特色

- 可切換四縣腔、海陸腔，並顯示腔調簡介。
- 提供職場日常、家庭親子／祖孫、生活實用句情境卡。
- 句型瀏覽、收藏、完成練習紀錄與每週摘要。
- 播放控制含慢速、重複選項；可使用瀏覽器錄音、回聽及清除錄音。
- 活動交流看板可依地區和主題篩選。
- LocalStorage 與 JSON API 儲存學習狀態，方便示範和本機開發。
- 不需前端編譯工具，Express 直接提供靜態網頁和 API，適合部署至 Render。

> 教材和活動是示範資料。句型標示為待客語使用者校訂的試作內容；尚未提供客語校訂音檔時，瀏覽器會以中文語音試播中文句子，並非客語標準發音。活動卡片也明確標成示範資訊，上線前請替換並查證來源。

## 系統架構

```text
瀏覽器（HTML / CSS / 原生 JavaScript）
  ├─ LocalStorage：偏好、收藏、每日練習備用資料
  ├─ MediaRecorder：本機錄音和回聽，不上傳錄音
  └─ HTTP JSON API
       └─ Node.js + Express
            ├─ data/lessons.json、dialects.json、activities.json（唯讀種子資料）
            └─ DATA_DIR/state.json（可寫入的示範使用者狀態）
```

### API 路徑

| 方法 | 路徑 | 說明 |
| --- | --- | --- |
| GET | `/api/health` | 健康檢查 |
| GET | `/api/content` | 取得腔調、句型、活動資料 |
| GET | `/api/state` | 取得偏好、收藏、練習紀錄 |
| PUT | `/api/preferences` | 更新偏好腔調 |
| PUT | `/api/favorites/:lessonId` | 切換句型收藏 |
| POST | `/api/practice` | 記錄完成的句型練習 |

## 環境需求與設定

- Node.js 20 或更新版本
- npm（隨 Node.js 安裝）
- Git（推送至 GitHub 時需要）

複製環境變數範例檔：

```powershell
Copy-Item .env.example .env
```

`.env.example` 列出本機所需設定，不含金鑰：

| 變數 | 預設值 | 用途 |
| --- | --- | --- |
| `PORT` | `3000` | HTTP 服務連接埠；Render 會自動提供 `PORT` |
| `DATA_DIR` | `./data` | 使用者狀態 JSON 的寫入目錄；種子資料不放在此設定下 |
| `NODE_ENV` | `development` | 執行環境；部署時設為 `production` |

伺服器直接讀取 `process.env`。Node.js 20 可用以下方式載入 `.env`：

```powershell
node --env-file=.env server.js
```

## 本機啟動與測試

安裝相依套件並啟動：

```powershell
npm install
npm start
```

開啟 `http://localhost:3000`。開發模式可使用 `npm run dev` 自動監看伺服器程式。

執行程式語法檢查：

```powershell
npm run check
```

伺服器啟動後，可在另一個 PowerShell 視窗檢查健康狀態和內容 API：

```powershell
Invoke-RestMethod http://localhost:3000/api/health
Invoke-RestMethod http://localhost:3000/api/content
```

目前專案尚未建立自動化單元測試；`npm run check` 檢查 JavaScript 語法，以上 API 指令提供本機煙霧檢查。

## 示範資料和儲存

- `data/dialects.json`：腔調名稱、地區與簡介。
- `data/lessons.json`：情境句型卡；`audio` 欄位可指向之後加入的校訂音檔。
- `data/activities.json`：活動看板卡片與篩選欄位。
- `DATA_DIR/state.json`：伺服器存放的偏好、收藏與練習紀錄。此檔會被 `.gitignore` 排除。

此範例沒有登入、多使用者隔離或正式資料庫；伺服器端 JSON 狀態是單一共享示範資料。公開服務前，應依產品需求加入身份驗證與 PostgreSQL 等資料庫。若 Render 使用無持久磁碟的服務型態，本機狀態檔可能於重新部署後消失；需要持久狀態時可掛載 Persistent Disk，並把 `DATA_DIR` 設為掛載目錄。

錄音由瀏覽器在本機處理，最長 30 秒，不會送往伺服器；清除或離開頁面後不保留。使用者需授權麥克風，部署網站請使用 HTTPS。瀏覽器語音辨識不支援此示範的客語跟讀評分，因此錄音提供自行回聽比對，不會宣稱自動評分。

## 部署至 Render

1. 將專案推送至 GitHub。
2. 在 Render 建立 Web Service 並連結儲存庫。
3. Build Command 設為 `npm install`，Start Command 設為 `npm start`。
4. 在 Render 設定 `NODE_ENV=production`。`PORT` 由平台提供；如需保留伺服器端狀態，另掛 Persistent Disk 並設定 `DATA_DIR`。

## 推送至 GitHub

先在 GitHub 建立空白儲存庫（不要勾選建立 README、`.gitignore` 或授權條款，避免第一次推送時需要合併），再於專案根目錄執行：

```powershell
git init
git add .
git status
git commit -m "Initial commit: Hakka learning app"
git branch -M main
git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/<YOUR_REPOSITORY>.git
git push -u origin main
```

請把 remote 範例中的帳號和儲存庫名稱換成自己的 GitHub 資訊。若已設定過 `origin`，可用 `git remote set-url origin <GITHUB_REPOSITORY_URL>` 更新網址。推送前先確認 `git status`，並確定 `.env`、`node_modules` 和 `data/state.json` 沒有出現在待提交清單。
