# xStyle 開發進度與未完成項目

盤點日期：2026-12-19。以下為接手前的歷史快照，檔案路徑與測試結果以當時的 `dev` 為準，對照上游 `master` 與發行版 `3.1.2`。目前進度見 [rsbuild 遷移方案](MV3_ASSESSMENT.md#rsbuild-遷移方案)。

**原開發者最後在重寫管理頁，進度停在樣式清單。** 2023 年的變更依序重建背景服務、樣式編譯器、網頁套用與安裝腳本、彈出視窗，最後加入清單及空白編輯器。從提交順序與程式入口判斷，目標是把舊版功能搬到 React 與 TypeScript。`src/manifest.json` 仍指定 Manifest V2，未見這輪重構已開始移植 MV3 的證據。公開紀錄無法說明停工原因或後續承諾。

## 版本與時間線

| 時間                | 可查證的進度                                                                                                           | 接手時的用途                                                               |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 2018-07-23          | 上游發布 [3.1.2](https://github.com/FirefoxBar/xStyle/releases/tag/3.1.2)，提供 CRX、XPI。                             | 以這版的資料格式與使用行為作相容性基準。                                   |
| 至 2018-10-13       | [master](https://github.com/FirefoxBar/xStyle/commits/master/) 另有 userstyles.org 偵測、相依套件及說明變更。          | 比對舊功能時須區分發行版與分支末端。                                       |
| 2018-10 至 2019-02  | `dev` 前 11 筆差異引入 npm、Webpack 4、Vue 2，版本標為 4.0.0，最後一筆為 `Add export`。                                | `old/`、Vue 與舊 JavaScript 可供查找行為；要確認新入口是否有呼叫。         |
| 2023-03-27 至 04-02 | 重新初始化為 React 17、Semi UI、TypeScript、ice.js，更新背景頁、編譯器、套用與安裝流程，用 SharedWorker 執行解析。     | `package.json` 標為 4.1.0，沒有對應的上游發行版。                          |
| 2023-04-03 至 04-04 | [dev](https://github.com/FirefoxBar/xStyle/commits/dev/) 加入彈出視窗，再以 `refactor: add styles list` 加入管理清單。 | 此輪共 9 筆。最後一筆也建立了空白的 `src/pages/options/editor/index.tsx`。 |

可用 `git log --reverse --format="%as %s" master..dev` 核對兩輪共 20 筆變更，並以 `git show 3.1.2:manifest/chrome.json` 比對舊入口。2025 年另有針對 `master` 的 [MV3 提案 #92](https://github.com/FirefoxBar/xStyle/pull/92)，已關閉且未合併。

## 使用者目前能走到哪一步

以下依入口與呼叫關係判讀；建置未通過，表內「已有」表示程式已存在。路徑以 `src/` 為基準，`background/` 與 `popup/` 分別簡寫自 `pages/background/` 與 `pages/popup/`。

| 操作                         | 已有                                                                                                                    | 中斷點與影響                                                                                                                                                                                                       |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 載入擴充套件                 | `pages/background/index.ts` 初始化訊息、導覽、選單、標頭處理與更新。                                                    | `manifest.json` 沒有 `content_scripts`，也沒找到動態註冊；即使背景啟動，網頁也缺少接收樣式與偵測安裝的腳本。背景檔、圖示與語系的封裝另有疑點，見下文。                                                             |
| 開網頁、即時切換樣式         | `background/core/styles.ts` 可查詢樣式；`background/web-navigation.ts` 監聽導覽及歷史紀錄變更。                         | `pages/inject-apply/index.ts` 初次與新增時只傳 `matchUrl` 等條件，缺 `asHash: true`，收到樣式陣列，套用端卻需要依 ID 分組的片段。收到啟用中的 `STYLE_UPDATED` 時只呼叫 `retireStyle`，註解所說的再次套用沒有執行。 |
| 在彈出視窗查看本站與切換開關 | `pages/popup/index.tsx` 有搜尋、管理、單筆與全域控制。                                                                  | 用 `url` 查的是樣式來源，本站應傳 `matchUrl`。單筆混用 `enable` 與 `enabled`。全域初始化取反 `disableAll`，更新事件卻直接取值；`share/pages/api.ts` 送出的 `SET_PREFS` 在 `background/api-handler.ts` 沒有處理。   |
| 管理、編輯及備份             | `pages/options/sections/styles/` 可讀取清單、切換四種排序。卡片的啟用開關有送出儲存。                                   | 開關未同步畫面狀態；新增、從檔案安裝、全部更新，以及卡片編輯、進階設定、刪除、更新、匯出按鈕未接操作。背景有 `remove`，訊息介面未公開。`pages/options/index.tsx` 僅呈現清單與 Wiki，設定、匯入匯出只有導覽項目。   |
| 從選單或彈出視窗開啟管理頁   | `background/menus.ts` 已接右鍵選單與快捷鍵，`popup/utils.ts` 有新增及編輯網址。                                         | 分別使用 `manage.html`、`options/options.html`、`options.html`；管理頁未處理 `?action=add` 或 `?action=edit`，編輯器未接入。                                                                                       |
| 從網站安裝                   | `pages/inject-install/index.ts` 會讀 `xstyleInstall` 或 `open.html?code`、下載、要求確認。背景可依相同來源網址沿用 ID。 | 此入口固定走 JSON 解析。舊版的 userstyles.org、freestyler.ws 專用腳本不在本次建置入口內。尚需驗證來源、跨站下載、格式辨識及同來源重裝。                                                                            |
| 接收樣式更新                 | `background/auto-updater.ts` 啟用後立即檢查，再每四小時檢查，含 MD5 比對。                                              | `background/core/styles.ts` 的 `remoteUpdate` 在一般下載及 userstyles.org 有進階設定的兩條路徑，都把解析與存回留在 `TODO` 註解中；呼叫端也未等待完成。即使下載成功，樣式仍不會更新。                               |
| 沿用資料與偏好               | `background/core/db.ts` 沿用 IndexedDB `xstyle` 第 4 版、`styles` 自增 `id`；偏好沿用 `settings`。                      | 同版資料庫不會再觸發 `onupgradeneeded`，升級寫回已註解，`background/upgrade.ts` 空白。`updateStyleFormat` 只在安裝路徑使用。`share/core/storage.ts` 可選本機儲存，變更監聽卻只處理 `sync`。                        |
| 雲端與外部編輯器             | 仍可找到 `core/cloud/`、`pages/options/GhostText.js` 及 `pages/inject-cloud/`。                                         | 新入口尚未串完登入、同步或外部編輯流程。`inject-cloud` 送出 `CLOUD_LOGIN`，背景訊息處理器沒有對應分支。無法據此判定作者要移除這些功能。                                                                            |

### 樣式解析與比對：已重現的問題

這些問題在改動 MV3 前就存在。**精準網址規則可能擴大成全域樣式**，因此修好建置後也不宜直接拿使用者資料重編或覆寫。

測試方法：在隔離的原始碼複本用 TypeScript `transpileModule` 轉為 CommonJS，以替身取代瀏覽器 API、偏好、通知及資料庫。呼叫 `pages/worker-style-parser/style-complier.ts` 的 `parseStyleFile`，將產出的片段交給 `pages/background/core/styles.ts` 的內部函式 `sectionAppliesToUrl`。僅在記憶體中開放該函式供測試，未啟動瀏覽器或 SharedWorker。

以 `@-moz-document 條件 { body { color: red } }` 為輸入，依序測試 A ＝`https://a.example/`、B ＝`https://b.example/`、C ＝`https://a.example/private`。「—」表示未測。

| 條件                                                                         | 預期命中 | 實測 A／B／C                     | 判讀                                                                       |
| ---------------------------------------------------------------------------- | -------- | -------------------------------- | -------------------------------------------------------------------------- |
| 直接輸入 `body{color:red}`，無外層條件                                       | A、B、C  | 是／是／—                        | 全域對照組正常。                                                           |
| `url("https://a.example/")`                                                  | 僅 A     | 是／是／—                        | 切割參數時取得 `url(`，辨識鍵卻是 `url`；`urls` 等條件皆空，落入全域分支。 |
| `domain("a.example")`                                                        | A、C     | 拋出 `getDomains is not defined` | 比對函式未匯入 `share/core/utils.ts` 的 `getDomains`。                     |
| `url-prefix("https://a.example/")`                                           | A、C     | 是／否／—                        | 前綴對照組正常。                                                           |
| `regexp("^https://a[.]example/.*$")`                                         | A、C     | 是／否／是                       | 此正規表示式符合預期。                                                     |
| `url-prefix("https://a.example/"), exclude("^https://a[.]example/private$")` | 僅 A     | 是／否／否                       | 排除規則優先。                                                             |

另須保留子網域案例：[上游樣式格式](https://github.com/FirefoxBar/xStyle/wiki/樣式格式)描述相同網域，`3.1.2` 的 `scripts/storage.js` 卻會列出父網域。建議以舊版實際行為建立測試，明確記錄 `sub.a.example` 是否繼承 `a.example`。

其餘編譯案例：

- 在 `/* ==UserStyle==` 與 `==/UserStyle== */` 之間逐行放入 `@name Demo`、`@updateURL https://a.example/a.css`，後接 `body{color:red}`。結果 `name`、`updateUrl` 都是空字串。`parseStyleFile` 從解析結果取了 `type` 和進階設定，未帶回這兩欄。
- 將上述 `@updateURL` 換成 `@advanced color accent "Accent" #ff0000`，正文換成 `body{color:/*[[accent]]*/}`。預設值已解析，輸出卻為 `body{color:undefined}`。`getAdvancedSaved` 收到整份 `advanced.item`，應檢查目前項目 `advanced.item[k]`。
- `parseStyleJSON('{"name":"Demo","code":"body{color:red}"}')` 讀取 `json.advanced.css` 時拋錯。雖已建立含預設值的 `advanced`，後面仍直接讀原始物件。舊檔缺欄位時須能匯入或指出不相容欄位。
- 指定 `type: 'less'` 的 `@color: red;body{color:@color}` 及 `type: 'sass'` 的 `$color: red;body{color:$color}` 在 Node.js 均輸出 `body{color:red}`。這只驗證最小語法；瀏覽器封裝與實際複雜樣式仍待驗證。

## 建置與發布檢查

在 Windows、Node.js 26.13.0，以 `git archive` 匯出 `dev`，在兩個暫存目錄分別連結工作區既有的 `node_modules`，設定 `CI=true`、`BROWSER=none` 後執行 `npm.cmd run build`。實際使用 ice.js 2.6.6、Webpack 5.72.0。兩次皆以結束碼 1 失敗。

1. **原依賴目錄**：`Can't resolve 'cssnano'`。`package.json` 及 `pnpm-lock.yaml` 有宣告，本機根層缺連結。
2. **僅在暫存複本補連結**：把 `src/node_modules/cssnano` 指向已安裝的 `cssnano@6.0.0` 後，`lilconfig@2.1.0` 缺 `fs`、`os`，`svgo@3.0.2` 缺 `fs`、`os`、`url`。這些是 Node.js 模組。先確認瀏覽器需要哪些壓縮功能，再決定是否移除執行期壓縮或改用瀏覽器可用的組合。

此次未依鎖檔全新安裝，結果只適用於上述環境。建置辨識出 `background`、`inject-apply`、`inject-install`、`inject-cloud`、`worker-style-parser`、`popup`、`options` 七個入口，未產生可供驗收的完整套件。工作區另有未受 Git 追蹤的 `dist/manifest.json` 標為 MV3，無法從這次建置確認來源。

即使建置成功，仍須查核：

- **產物路徑**：`build.config.js` 的腳本輸出在 `assets/js/`，清單卻引用根目錄 `background.js`；圖示分別引用 `assets/images/` 與 `images/`。`scripts/webpack/externals.js` 有處理 React、ReactDOM 和清單版本，未見複製 `src/_locales/` 的步驟。應逐項核對實際產物，包含 `default_locale: en`。
- **發布對象**：`extension.json` 仍使用 `HeaderEditor-{VER}`。`scripts/pack-utils/cws.mjs` 以 `chrome.id` 的 `eningockdidmgiojffjmkdblpjocbhgh` 上傳，與原商店公鑰算出的 ID 不符；`chrome.crx` 又填入商店版 ID，與上游獨立版 CRX 不符。詳見[各通路身分核對](MV3_ASSESSMENT.md#各通路身分核對)。`scripts/pack.mjs` 可觸發簽署與上傳，本次未執行打包或發布。

接手時，優先取得可重現的建置和可還原的舊資料樣本，接著修正樣式適用範圍、解析及儲存，再驗證安裝、套用、切換、編輯、匯出與更新。這些缺口應與 [MV3 平台變更](MV3_ASSESSMENT.md) 分別估算。
