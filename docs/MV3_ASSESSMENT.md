# xStyle 的 Manifest V3 升級評估

評估日期：2026-12-19。目標為桌面版 Chrome 一般安裝通路與 Firefox，保留舊使用者的樣式、設定與適用範圍。本文保留接手時的技術評估，實作進度見下方 WXT 遷移方案，瀏覽器驗收待辦。既有缺陷與重現條件見[開發進度與未完成項目](DEVELOPMENT_STATUS.md)。

**可行，建議以 `dev` 為維護基礎，工作量大。** [Chrome 139 起已全面停用 MV2](https://developer.chrome.com/docs/extensions/develop/migrate/mv2-deprecation-timeline)，一般使用者要繼續在 Chrome 使用就必須升級。最需要先證實的三件事是：舊資料能否無損讀取、嚴格內容安全政策下能否正確套用及移除樣式、背景停止再啟動後能否完成編譯與更新。

## 從哪個版本接手

| 選項                                                        | 可以沿用                                                          | 主要成本與判斷                                                                                                                                                                                                                                                                                            |
| ----------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dev`                                                       | TypeScript 的樣式模型、IndexedDB、訊息介面、解析器與 React 清單。 | 建議長期維護採用。背景與頁面已有分工，可共用核心並分別產生兩種瀏覽器套件。須另計修復建置、樣式比對、編輯器、匯入匯出和更新流程的工時。                                                                                                                                                                    |
| `master` 或 `3.1.2`                                         | 較完整的舊管理介面、網站整合、既有資料及行為。                    | 適合作為相容性對照。若只想先恢復舊介面，仍要拆開 `scripts/storage.js` 對 `window.indexedDB`、背景頁的依賴，替換 `messaging.js` 的 DOM 與舊工具列 API、`common.js` 的 XMLHttpRequest，以及背景計時器與本機儲存。                                                                                           |
| 沿用 [PR #92](https://github.com/FirefoxBar/xStyle/pull/92) | 可參考清單改名、背景入口和網路規則的改動。                        | 這是 2025 年對 `master` 的提案，已關閉且未合併。它以 `importScripts` 載入舊腳本，其中 `background.js` 又有 `export {}` 模組語法，且舊背景頁依賴仍在。[測試者回報](https://github.com/FirefoxBar/xStyle/pull/92#issuecomment-3170716047)管理頁持續載入、無法安裝樣式；本次未重現該版本，也未確認單一根因。 |

建議將「恢復既有功能」與「平台相容」分開估工。例如 `remoteUpdate` 下載後沒有儲存，是現有缺口；把四小時計時器改成可喚醒背景的排程，才是 MV3 的工作。兩者都完成後才能交付自動更新。

## WXT 遷移方案

**方案已確認。** 以 `dev` 為基礎，直接在 MV3 架構下完成原作者的重構，以 `3.1.2` 作為舊資料與功能相容性的對照。以 WXT 與 Vite 取代 ice.js 和 Webpack，沿用 React、Semi UI 及既有介面設計。

- 建置：`wxt.config.ts` 管理雙平台 MV3 清單、快捷鍵、圖示及識別資料；以 `src/entrypoints/` 為入口，九套語系由 `public/_locales/` 複製。操作方式見 [README](../README.md#開發與建置)。
- 資料：沿用 `xstyle` 第 4 版的 `styles`，讀取時補齊缺欄，保留原始記錄。偏好優先讀取 `sync.settings`，已有本機設定或無法使用同步儲存時支援 `local.settings`。由擴充套件頁面補回舊 `localStorage` 的缺值，保留原值。管理操作透過單次訊息回應，確認交易完成才通知其他畫面。
- 網址比對：精準網址、前綴、含子網域的網域與完整正規表示式採聯集，排除條件優先；沿用舊版 `domain ("example.com")` 等含空白的寫法，不支援的頁面不套用。必要測試為舊資料讀取、交易與適用範圍，另由使用者驗收兩端瀏覽器。
- 編譯：PostCSS 依原始順序切分全域與 `@-moz-document` 片段。接受 CSS、Less、Sass 的 SCSS 語法、xStyle UserStyle 標頭與 JSON。進階選項支援文字、色彩、下拉選單及圖片，保留原始碼供再次編譯。拒絕無法解析的範圍、循環替換與外部編譯器匯入；移除 `cssnano`，不壓縮使用者樣式。
- 套用：每個頁框依序要求背景更新，保留上一次實際注入的文字，以 `AUTHOR` 順序替換異動部分。完整導覽建立新狀態，歷史紀錄、片段網址、偏好、權限及樣式異動通知既有頁框重算。徽章計算頂層頁面啟用數。撤銷授權後瀏覽器可能同時拒絕移除，重新載入可清除原頁殘留；新授權的既有頁面也請重新載入。
- 背景：只有擴充套件頁面可要求讀寫清單、設定及編譯；內容腳本只能針對訊息所在的分頁及頁框請求套用或從支援的網站開啟安裝流程。管理頁、工具列選單和快捷鍵共用 `options.html` 與偏好。
- 網站安裝：支援 GitHub Pages、Gitee Pages、firefoxcn.net、userstyles.org 和 freestyler.ws 的安裝事件及舊安裝連結。管理頁顯示實際下載網址，先確認下載，再確認儲存。背景僅接受已授權的 HTTP 或 HTTPS，禁止帶入帳號、密碼、Cookie 或跟隨重新導向；不修改網站標頭。
- 舊站相容：在 freestyler.ws 的舊樣式頁插入 xStyle 按鈕，點擊時以隨套件提供的函式讀取頁面的 `PageParams`，不執行下載的腳本。userstyles.org 接受原始及 Chrome 版安裝與更新事件，依目前樣式頁的安裝狀態提示可安裝或更新，不在頁面載入時連線檢查 MD5。確認下載後才讀取該分頁的選項，沿用舊版非英數鍵名；選項值及圖片不放進網址。新安裝可帶入網站選項，重新安裝優先保留個人設定。寫入成功才通知原頁 `styleInstalled`。網站仍須提供對應的頁面元素及下載服務。
- 更新：手動與排程共用下載、編譯及寫入流程。排程須開啟全域與單筆自動更新，每四小時以 `alarms` 觸發；本機保留未完成的樣式 ID，背景中斷後繼續。MD5 僅用於判斷是否有更新。保留名稱、啟用狀態、進階選項及原更新來源，下載失敗、格式錯誤或期間已編輯的樣式不覆寫。
- 舊樣式更新：接受 `@-moz-document` 最後一個有效條件後的一個逗號，保留所有適用及排除條件。空白條件、連續逗號或未知條件仍會中止更新，管理頁顯示樣式名稱及錯誤原因。
- 介面：管理頁及彈出視窗共用背景快照、語系與深色模式。管理頁支援清單、編輯、進階選項、偏好及備份還原，`options.html?action=add&domain=…` 及 `?action=edit&id=…` 可直接進入 CodeMirror 編輯器。雲端登入、雲端備份與發布腳本未啟用。
- GhostText：沿用舊版 `editor.gt.port`，各編輯頁自行建立協定 1 的 HTTP 與 WebSocket 連線，避免背景休眠影響編輯。驗收雙向文字、UTF-16 多重選取、斷線與重連，確認離頁停止通訊、外部修改未儲存前不寫入資料庫。
- 備份還原：預覽與寫入共用配對規則，同一筆舊樣式在一批匯入中最多取代一次。以多筆同來源、啟用狀態不同的樣式測試，確認重複匯入保留各筆 ID 及狀態。排程若在最後一筆寫入後中斷，下次喚醒時清理空佇列，後續仍可定期更新。
- 封裝：Sass 初始化時以字串建立例外類別，會被擴充套件的內容安全政策擋下。Vite 在建置時將套件內的固定函式轉為靜態程式，移除 Less 的腳本及外掛執行路徑。更新相依套件後，必須用 `pnpm test:build` 在禁止動態執行程式碼的環境重測兩端背景。此測試使用模擬的瀏覽器 API，實機驗收仍須另做。

### 技術取捨

| 項目             | 建議處理方式                                                                                          | 需要確認的部分                                                                                                                    |
| ---------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 擴充套件與建置   | 採用 WXT、Vite、`@wxt-dev/module-react`。由 WXT 管理入口、產生清單並分別建置 Chrome 與 Firefox 套件。 | 取代 `build.config.js` 與 `scripts/webpack/` 的入口、靜態資源及清單處理。React 與 ReactDOM 隨介面打包，移除對外部全域變數的依賴。 |
| 使用者介面       | 保留 React、ReactDOM、Semi UI、Semi Icons，沿用彈出視窗、樣式清單及語系元件。                         | 選用相容版本一併升級 React、型別與元件庫。驗證表格、開關、深色模式及多語系，不另換 UI 元件庫。                                    |
| 編輯器與樣式編譯 | 沿用已選用的 CodeMirror 6、PostCSS、Less 與 Sass。                                                    | 已接上編輯器並移除 `cssnano`，仍需在瀏覽器驗證編輯、進階選項與套用效果。                                                          |
| 資料與語系       | 保留 IndexedDB、瀏覽器的 `storage` 與 `i18n` API。                                                    | 沿用 `xstyle` 資料庫、`settings` 偏好及九套語系；這次框架遷移不另換資料格式或引入資料庫套件。                                     |
| 開發工具         | 保留 pnpm，配合建置需求升級 TypeScript、ESLint、Prettier。                                            | 依套件相容性決定版本，讓型別檢查、程式碼檢查及建置使用同一份鎖檔。若需安裝或升級 Node.js，另行取得同意。                          |

### 七個既有入口如何移轉

建議將 WXT 的 `srcDir` 設為 `src`，入口集中在 `src/entrypoints/`。入口負責宣告執行環境與啟動時機，既有的畫面、解析與資料存取邏輯可留在原模組。以下左欄名稱對應 `src/pages/` 下的目錄。

| 現有入口              | 建議的 WXT 入口或執行位置                | 移轉重點                                                                                                                    |
| --------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `background`          | `background.ts`                          | 在 `defineBackground` 內同步註冊事件，移開匯入模組時就存取背景頁或 DOM 的操作。兩端共用事件邏輯。                           |
| `popup`、`options`    | `popup/index.html`、`options/index.html` | 分別掛載既有 React 畫面。統一使用產出的 `popup.html` 與 `options.html`，核對右鍵選單、快捷鍵及新增、編輯連結。              |
| `inject-apply`        | `apply.content.ts`                       | 在獲授權的頁框於 `document_start` 啟動，通知背景比對網址及套用樣式。                                                        |
| `inject-install`      | `install.content.ts`                     | 限定支援的安裝網站，保留安裝事件與連結，交由背景驗證下載來源。                                                              |
| `inject-cloud`        | `cloud.content.ts`                       | 僅在保留雲端登入且完成背景接收流程時，才對指定回呼頁註冊。                                                                  |
| `worker-style-parser` | 由背景或擴充套件頁面載入的編譯模組       | 先驗證能否在背景直接編譯；若需頁面環境，再採下文的 Worker 方案。移除對 `/assets/js/worker-style-parser.js` 固定路徑的依賴。 |

### 建置與驗收

在 `wxt.config.ts` 集中設定共用權限、快捷鍵、語系及各通路識別資料，由入口宣告背景、頁面及內容腳本。將 `src/_locales/` 的語系檔納入 `public/_locales/`，沿用 `public/images/`，核對輸出清單中的實際路徑。僅限指定的 Chrome 同 ID 測試建置使用[原商店公鑰](#各通路身分核對)。

WXT 預設為桌面版 Firefox 產生 MV2。下列指令明確指定兩端的 MV3 目標。

```powershell
pnpm exec wxt build -b chrome --mv3
pnpm exec wxt build -b firefox --mv3
```

已用 pnpm 鎖檔安裝並通過型別檢查、ESLint、單元測試和雙平台建置。`pnpm test:build` 檢查一般建置的清單、九套語系及背景啟動，在模擬的 API 和 IndexedDB 上測試 CSS、Less、SCSS、重複匯入及頁框套用與移除。Chrome 同 ID 產物另經公鑰換算核對。Firefox 建置仍提示 AMO 新送審的 `data_collection_permissions` 要求；這次只產生本機載入目錄，未簽署或送審。

實機驗收分成以下三類：

1. **建置遷移**：從鎖檔安裝後，兩個輸出目錄可直接載入，清單均為 MV3。Chrome 使用 `background.service_worker`，Firefox 使用 `background.scripts`。兩端都能顯示 Semi UI 畫面、圖示與翻譯，開發建置不會簽署或上傳。
2. **MV3 相容性**：檢查既有 `webextension-polyfill` 的非同步訊息回應能否在兩端運作。背景重啟、CSS 套用與移除、複雜樣式編譯、定時更新及舊資料遷移，依下文的[驗收條件](#驗收與決策)逐項測試。WXT 只負責其中的入口與建置設定。
3. **原作者未完成的功能**：依[現況盤點](DEVELOPMENT_STATUS.md)修復網址比對與解析，再完成編輯器、管理操作、匯入匯出和更新。雲端同步及 GhostText 是否納入發布，仍需確認服務可用性與發布範圍。

參考：[WXT 與 React](https://wxt.dev/guide/essentials/frontend-frameworks.html)、[入口與輸出路徑](https://wxt.dev/guide/essentials/entrypoints.html)、[清單設定](https://wxt.dev/guide/essentials/config/manifest.html)、[靜態資源](https://wxt.dev/guide/essentials/assets.html)、[瀏覽器及清單版本](https://wxt.dev/guide/essentials/target-different-browsers.html)、[瀏覽器 API 與相容性](https://wxt.dev/guide/essentials/extension-apis.html)。

## 平台差異與權限

共用樣式解析、比對、資料庫與介面；由建置程序輸出兩份清單。`scripts/pack.mjs` 已有展開平台專屬鍵的邏輯，但也會呼叫發布工具。開發建置就應能離線產生可直接載入的兩個目錄，驗證時不需要簽章或上傳。

| 項目                 | Chrome                                                                                                  | Firefox                                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 背景執行環境         | `background.service_worker` 指向實際產出的單一入口。無 `window`、DOM、`localStorage`。                  | 使用 `background.scripts` 的非持續性背景頁。兩端都按事件喚醒設計。                                                                                             |
| 工具列、選單、設定頁 | 兩端改為 `manifest_version: 3`、`action`、`browser.action`；選單情境由 `browser_action` 改為 `action`。 | 沿用相同設定。兩端都保留 `options_ui`、`commands`；一般管理入口可用 `runtime.openOptionsPage()`，新增及編輯共用同一個實際頁面路徑。                            |
| 網路請求             | 一般 MV3 套件無 `webRequestBlocking`，政策安裝例外不列入設計。                                          | 仍可使用阻擋式 `webRequest`，建議共用不依賴攔截的流程。                                                                                                        |
| 相容性與發布         | 若用 `offscreen`，API 至少需要 Chrome 109。                                                             | `scripting.insertCSS`、`removeCSS` 至少需要 Firefox 102；若用 `optional_host_permissions`，至少需要 128。MV3 簽署須指定 `browser_specific_settings.gecko.id`。 |

上述版本是個別 API 的下限。`build.config.js` 的舊編譯目標無法保證 API 可用。正式最低版本應以選定方案和實測結果決定，另行確認 Edge、Firefox Android 與企業環境。

權限依功能配置：

- **自動套用**：將 `*://*/*` 移出 `permissions`，在 `host_permissions` 宣告需要的網站範圍。保留 `storage`、`webNavigation`、`contextMenus`，採用下述注入與更新方案時加入 `scripting`、`alarms`。逐頁檢查授權；使用者未授權或已撤銷時，停止該站操作並顯示狀態。`activeTab` 需要使用者操作，無法單獨支援自動套用。
- **授權取捨**：預設支援全站樣式需說明廣泛網站權限的用途。若改採逐站授權，使用 `optional_host_permissions`，由使用者操作觸發申請，獲准後再註冊對應腳本。檔案網址另需使用者授權；瀏覽器內部頁及受保護商店頁應略過。
- **按需保留**：盤點 `tabs` 所讀取的敏感欄位是否已有網站權限涵蓋；有實際剪貼簿、容量需求才保留 `clipboardWrite`、`unlimitedStorage`。移除兩個阻擋式處理器後，確認無其他用途再移除 `webRequest`，同步修正 `src/share/core/utils.ts` 在模組載入時直接讀取 `browser.webRequest.filterResponseData` 的行為。

參考：[Chrome 清單遷移](https://developer.chrome.com/docs/extensions/develop/migrate/manifest)、[Chrome API 遷移](https://developer.chrome.com/docs/extensions/develop/migrate/api-calls)、[Firefox 背景設定](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/background)、[網站權限](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/host_permissions)、[選用網站權限](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/optional_host_permissions)。

## 主要工程與風險

### 1. 讓背景能隨時停止及恢復（高）

`src/pages/background/index.ts` 已檢查 `window` 是否存在，但它匯入的 `src/share/core/prefs.ts` 仍在頂層取得背景頁，缺設定時還會讀 `localStorage`。只替換背景入口就可能在註冊訊息監聽器前失敗。

- 在模組頂層同步註冊訊息、導覽、選單、快捷鍵與排程事件。事件處理時才等待偏好及資料庫就緒。把 `getBackgroundPage()` 改成明確的訊息或儲存讀寫；`cachedStyles` 可隨時從 IndexedDB 重建。
- 補齊 `SET_PREFS`、刪除與錯誤回傳，區分清單查詢與頁框套用的結果。檢查 `share/core/notify.ts` 的延遲批次傳送；單筆失敗、背景重啟或回應格式錯誤都要結束等待，讓介面可以重試。儲存應等 IndexedDB 交易完成後才通知頁面。
- 以 `alarms` 取代 `setInterval`。啟動或偏好改變時檢查四小時排程是否存在，停用時清除。記錄上次成功時間，避免每次喚醒都全量更新。逐筆等待下載、解析、寫入；中斷時保留舊版，下次從未完成的項目續作。
- 封裝後檢查背景腳本沒有依賴 HTML 先載入的全域物件、DOM 或動態 `import()`。選擇傳統腳本或靜態 ES 模組其中一種載入方式。

參考：[服務工作者遷移](https://developer.chrome.com/docs/extensions/develop/migrate/to-service-workers)、[腳本載入限制](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/basics)、[排程 API](https://developer.chrome.com/docs/extensions/reference/api/alarms)。

### 2. 在正確頁框套用、替換與移除 CSS（高）

舊版在 `document_start` 於各頁框執行套用腳本。建議恢復已授權範圍內的早期內容腳本，以 `all_frames: true` 讓每個頁框在就緒時通知背景。由背景依實際分頁、頁框與網址計算命中片段，使用 `scripting.insertCSS` 注入，並以 `scripting.removeCSS` 移除。導覽與單頁應用程式的網址變更也走同一套比對，避免初次請求與導覽事件重複注入。

- **移除須能重現原始注入**：每個頁框保留已套用的樣式 ID、確切 CSS 文字及 `origin`，背景喚醒後可向該頁框取回。修改或停用時用原值移除，再依順序套用新值；完整導覽後捨棄舊文件狀態。僅存最新 CSS 無法移除舊內容。
- **先維持既有層疊順序**：比較 `AUTHOR` 與 `USER` 對同權重規則及 `!important` 的影響。量測冷啟動到首次套用的時間及畫面閃爍；`document_start` 只保證內容腳本的執行時機，背景往返仍可能延後上色。
- **保留網站安全政策**：停用 `modify-csp.ts` 對全站回應標頭加入 `'unsafe-inline'` 的做法。多份 CSP 同時生效，只能進一步限制資源；像 PR #92 那樣再加一份寬鬆政策，無法解除原限制。以嚴格 CSP 頁實測注入、移除、圖片與字型載入，分開記錄 CSS 已套用和外部資源遭擋的情況。

參考：[內容腳本](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)、[Chrome scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting)、[Firefox insertCSS](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting/insertCSS)、[removeCSS](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/scripting/removeCSS)、[多份 CSP 的效果](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy)。

### 3. 讓複雜 UserStyle 能離線編譯（高）

`src/share/pages/style-parser.ts` 以 `new SharedWorker(...)` 配合記憶體中的 `Map` 等待結果。[SharedWorker 建構子由 Window 提供](https://html.spec.whatwg.org/multipage/workers.html)，Chrome 的背景服務工作者無法直接沿用。加上目前 `cssnano` 相依套件建置失敗，這是移植前最值得先做的編譯實驗。

1. 將純解析、進階選項替換、Less／Sass 編譯與訊息傳輸分開。先測試本機封裝的編譯器能否在兩端背景直接執行，並確認移除非必要壓縮後的樣式語意、檔案大小與耗時。
2. 若編譯器需要頁面環境或執行較久，Chrome 可按需建立 `offscreen` 文件，以 `WORKERS` 用途執行 Worker，透過 `runtime` 訊息傳回結果；Firefox 由背景頁承接。此方案增加權限、文件生命週期和中斷復原成本。排程更新必須能在管理頁關閉時完成。
3. 解析錯誤、Worker 結束或背景消失時，回報失敗或重試，不能只靠記憶體配對請求。編譯結果驗證成功再取代舊樣式，保留原始碼及使用者選項。
4. 編譯器與外掛隨套件提供，移除 `scripts/webpack/externals.js` 開發清單中的 `unsafe-eval`，檢查產物及相依套件是否動態產生程式碼。下載的 CSS、JSON 當資料處理；禁止遠端 JavaScript、可執行外掛及樣式內嵌腳本。

參考：[Chrome offscreen](https://developer.chrome.com/docs/extensions/reference/api/offscreen)、[擴充套件安全政策](https://developer.chrome.com/docs/extensions/develop/migrate/improve-security)、[遠端程式碼規範](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code)、[上游使用者需求 #91](https://github.com/FirefoxBar/xStyle/issues/91)。

### 4. 網站安裝與更新來源（中至高）

`inject-install` 目前直接在內容腳本下載，跨來源請求仍受網頁的 CORS 限制。建議只在支援的安裝網站註冊偵測腳本，依[舊版安裝方式](https://github.com/FirefoxBar/xStyle/wiki/從其他網站上安裝樣式)保留事件與安裝連結。由背景檢查訊息來源、下載網址、重新導向與網站權限，辨別 JSON 或 UserStyle，顯示來源並經使用者確認才安裝。頁面傳入的任意網址不能直接交給具廣泛權限的背景代抓。

先驗證 userstyles.org 在不修改 `Referer` 時能否下載。若仍需要且符合服務規範，再評估用 `declarativeNetRequest` 限定該服務、必要路徑與請求類型，並核對相應權限。不要沿用 `userstyles-org.ts` 對整站請求改寫標頭的範圍。舊安裝站、雲端登入及更新端點的可用性尚未實測，須與本機檔案安裝分別驗收。

參考：[跨來源請求](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests)、[Chrome webRequest](https://developer.chrome.com/docs/extensions/reference/api/webRequest)、[宣告式網路規則](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest)、[Firefox webRequest](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/webRequest)。

### 5. 既有資料與發布身分（高，發布前必查）

**原商店版公鑰可用來固定 Chrome 本機開發版的 ID。** 這能測試依賴固定來源的功能。正式升級仍要具備原通路的發布權限，並驗證資料確實保留。換 ID 會使用不同的儲存空間，須準備舊版匯出與新版匯入；已無法啟用舊版時，先保留原使用者設定檔及備份，勿要求使用者先解除安裝。

#### 各通路身分核對

比對提供的 RSA 2048 位元公鑰、[上游 3.1.2 發行檔](https://github.com/FirefoxBar/xStyle/releases/tag/3.1.2)、README 與 `extension.json`，結果如下。僅讀取公開金鑰及套件識別資料，未驗證套件簽章或商店後台權限。

| 通路                    | 身分與證據                                                                                             | 對發布的影響                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| Chrome 線上應用程式商店 | 提供的公鑰算出 `hncgkmhphmncjohllpoleelnibpmccpj`，與 README 商店連結相同。                            | `cws.mjs` 實際上傳及發布的 `chrome.id` 卻是 `eningockdidmgiojffjmkdblpjocbhgh`。須先確認有權更新原項目，並校正發布目標。 |
| Chrome 獨立版           | 從 `xstyle-3.1.2.crx` 的 CRX2 檔頭公鑰算出 `dbbjndgnfkbjmciadekfomemdiledmam`，符合 README 獨立版 ID。 | `crx.mjs` 只把 `chrome.crx` 寫入 ID 文字檔；實際簽署取決於私鑰。沿用獨立版 ID 需要對應的原私鑰。商店版公鑰不能簽署 CRX。 |
| Firefox 獨立版          | `xstyle-3.1.2.xpi` 內的 `applications.gecko.id` 是 `xstyle@addon.firefoxcn.net`，符合 `firefox.xpi`。  | 移植後保留該 ID，另核對簽署權。                                                                                          |
| Firefox Add-ons 商店    | `firefox.amo` 設為 `xstyle-amo@addon.firefoxcn.net`，尚未從商店版驗證。                                | 發布前比對實際項目與簽署帳號，不能套用 Chrome 的 `key`。                                                                 |

依 [Chromium 的 ID 算法](https://chromium.googlesource.com/chromium/src/+/main/components/crx_file/id_util.cc)，先將 `key` 從 Base64 解碼為 DER 公鑰，再計算 SHA-256。此公鑰的摘要為 `7d26ac7f7cd29e7bbfeb44bd81fc22f920d7c30c30114592ed580c512e4ce8a9`。取前 16 個位元組，將每個十六進位數字 `0` 至 `f` 依序映射到 `a` 至 `p` 即得商店版 ID。

要做同 ID 測試時，將下列欄位合併至 **Chrome 開發用** `manifest.json`，在獨立的測試設定檔載入未封裝項目，用 `chrome://extensions` 核對 ID。避免在日常設定檔與原版共用身分。這只驗證開發版識別碼，正式更新與舊資料遷移要另外驗收。

```json
{
  "key": "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAksuuyPM5L9R5NoXf8sGDEbu2RQ58587qGckJetNTNFJr9Unx3OFVa1VhQg0U40PsBZ6jxNMpNMdIqZPu7bwxU+Gs8YfJBFsgSMS/Z4QaGIRXPscDlRpu02K701GQB7u2KY5s1oR3KA9xK8YgQy2udGzcDpdrO8rPFQVQ0hS+sUOUr3FDFHrfNJCXc0fOGEZbn2sObwO5k+hLQnJq8x3YTSH19Wssb/5WKYr6TpYj9UHG2TGll0nuaN9UAJYkjzGo0P90sn/P4yOn6I8p1/b3sRjHY3uqDe5vVqC3XyRhY7NCZmcuaMt2swEgDt4JRcjFDYBLcDX3CfiiFkBogcMKUQIDAQAB"
}
```

參考：[Chrome 清單的 key 欄位](https://developer.chrome.com/docs/extensions/reference/manifest/key)、[更新既有商店項目](https://developer.chrome.com/docs/webstore/update)、[自行封裝與更新 CRX](https://developer.chrome.com/docs/extensions/how-to/distribute/host-on-linux)。

#### 資料遷移與簽署

- 同 ID 升級時先在設定檔副本驗證能開啟 `xstyle` 第 4 版資料庫。先讀取、備份並比對 `styles`，保留 ID、原始碼、片段與排除條件、名稱、啟用狀態、進階設定及更新資訊。若需要資料轉換，使用可重複執行的版本化遷移，驗證成功再標記完成。禁止拿解析失敗或規則遺失的結果覆蓋原資料。
- 優先讀取實際使用的 `storage.sync` 或 `storage.local` 中的 `settings`，只補缺值。確需讀舊 `localStorage` 時，由 Chrome 的 `offscreen` 文件使用 `LOCAL_STORAGE` 用途，或由擴充套件頁面一次性搬移；Firefox 可用背景頁。驗證完成前保留舊值。
- 核實 Firefox 正式 ID，按通路設定簽署。2025-11-03 起，新送審的 AMO 擴充套件須宣告 `data_collection_permissions`；依實際資料傳輸與送審類型核對，尤其是雲端同步與更新請求。

參考：[Chrome 儲存與轉移](https://developer.chrome.com/docs/extensions/reference/api/storage)、[Firefox 簽署設定](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings)、[Mozilla 資料收集同意規範](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/)。

## 驗收與決策

下列為尚待使用者執行的瀏覽器測試。請先以隔離設定檔和可公開的複雜 UserStyle 樣本驗證前三項，特別注意原地升級前後的資料差異。

| 優先度     | 情境               | 通過條件                                                                                                                                                                 |
| ---------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 必要       | 乾淨建置與冷啟動   | 鎖檔安裝後可分別載入 Chrome、Firefox 套件。清單指向的檔案、語系及圖示齊全。手動停止背景後直接開管理頁、使用快捷鍵或開網頁，首次請求都能結束。                            |
| 必要       | 原地升級與匯入     | 在設定檔副本測同 ID 升級，另測跨 ID 匯入。比對筆數與每筆欄位，重跑不重複，模擬中斷能回復。缺欄位或壞檔不會清空資料。                                                     |
| 必要       | 編譯與適用範圍     | 重跑[已知失敗案例](DEVELOPMENT_STATUS.md)與實際的 Less、Sass、進階選項樣本。精準網址不外溢、網域與排除正確；嚴格 CSP、跨來源頁框、單頁導覽及重新載入均無殘留或重複樣式。 |
| 發布前     | 管理與即時變更     | 安裝、新增、編輯、重新啟用、全域停用、刪除、匯出再匯入均成功。清單、彈出視窗、徽章與網頁結果一致，拒絕或撤銷網站權限有明確結果。                                         |
| 發布前     | 背景更新與失敗復原 | 關閉所有擴充套件頁面，觸發排程，驗證有變更、無變更、離線、編譯失敗及背景中斷。成功才寫入，保留使用者設定，失敗仍能用舊樣式。                                             |
| 依發布範圍 | 外部服務與送審     | 逐站確認安裝及更新；若保留雲端或 GhostText，需實測授權、同步或外部編輯。逐通路核對簽署 ID、權限理由與資料聲明，確認後才啟用發布腳本。                                    |
