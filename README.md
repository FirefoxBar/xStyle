# xStyle

[![Build Status](https://img.shields.io/travis/FirefoxBar/xStyle/master.svg?style=flat-square)](https://travis-ci.org/FirefoxBar/xStyle)
[![GitHub release](https://img.shields.io/github/release/FirefoxBar/xStyle.svg?style=flat-square)](https://github.com/FirefoxBar/xStyle/releases)
[![license](https://img.shields.io/github/license/FirefoxBar/xStyle.svg?style=flat-square)](https://github.com/FirefoxBar/xStyle/blob/master/COPYING)
[![Gitter](https://img.shields.io/gitter/room/FirefoxBar/xStyle.svg?style=flat-square)](https://gitter.im/FirefoxBar/xStyle)

A style manager.

For more documentations, please visit [wiki](https://github.com/FirefoxBar/xStyle/wiki).

## 開發現況

開發版採用 rsbuild、React 與 Semi UI，目標為 Chrome、Firefox 桌面版 Manifest V3。下方商店連結指向舊版，請用獨立的測試設定檔驗收開發版，先備份既有資料。

另見[接手時的開發進度](docs/DEVELOPMENT_STATUS.md)及 [Manifest V3 升級評估](docs/MV3_ASSESSMENT.md)。

### 管理樣式

- 開啟 HTTP 或 HTTPS 的 `.user.css` 原始檔，可按頁面上的 xStyle 安裝按鈕，確認下載與內容後再安裝。若網站強制下載，請使用「從檔案安裝」。
- UserCSS 支援 `@var` 的文字、色彩、勾選、選單、數字及範圍，並可用 `@preprocessor default`、`uso`、`less`、`scss`。直接在原始碼修改變數宣告，在「進階選項」修改個人值。一般 CSS 可用 `var(--變數名)`，Less 用 `@變數名`，SCSS 用 `$變數名`。不支援 Stylus 語法的預處理器或外部程式碼。
- 可匯入 Stylus 匯出的 JSON 樣式陣列，包含一般片段及含 `sourceCode` 的 UserCSS。沿用自訂名稱、啟用狀態及變數值，略過 Stylus 本身的設定與排序。若樣式有額外的網站包含或排除清單，請先將條件整合至原始碼再匯入，避免擴大套用範圍。
- 從工具列開啟管理頁，搜尋、排序或新增樣式。點選編輯可修改原始碼、啟用狀態、更新網址與進階選項。支援 CSS、Less、SCSS，以及包含 `@-moz-document` 的 UserStyle。
- 樣式卡片統一最小高度，適用範圍最多預覽兩行。點選範圍可在浮層捲動查看完整清單，開啟時不會撐高卡片。按 Esc 或點選外部即可關閉。`*` 表示全域，`−` 表示排除條件。
- 在「進階選項」調整套用值，在「進階代碼」新增或變更文字、色彩、下拉式清單與圖片定義。用 `/*[[accent]]*/` 引用名為 `accent` 的選項。圖片可選預設項目、輸入網址或讀取本機檔案。變更鍵名後也須更新原始碼中的引用。
- 樣式卡片的「匯出」可以暫時修改名稱、作者、首頁與更新資訊，不會改動已安裝的樣式。分享格式有 JSON 或 `.user.css`、`.user.less`、`.user.scss`，僅含原始碼、選項定義與中繼資料。分享前仍應檢查原始碼和預設值。
- 「備份」會將個人選項和本機圖片一起存進 JSON，請妥善保管。單筆備份在樣式卡片的匯出區，整批備份在「匯出與匯入」。
- 從檔案安裝可同時選取多個樣式檔或 JSON。全部解析成功後，會列出名稱及取代項目，確認後整批寫入。相同來源網址會沿用原本的 ID；沒有來源時以名稱與原始碼辨識。若多筆共用同一來源，優先配對名稱及原始碼相同者，其餘依順序逐筆配對，多出的樣式會新增。可從樣式卡片匯出單筆，或從「匯出與匯入」備份全部樣式。
- 網站安裝須先確認下載來源，再檢視內容與進階選項。從同一來源重新安裝會保留既有名稱、啟用狀態、自動更新及個人選項，可在確認前調整。從舊版 userstyles.org 表單安裝時，請保留原分頁以讀取選項。JSON 備份還原則以備份內容為準。
- 搜尋可輸入文字或 `/正規表示式/`，比對名稱、作者、來源、更新網址及原始碼。樣式卡片可開啟來源首頁，或直接切換個別自動更新。
- 彈出視窗列出適用於目前頂層網址的樣式，可切換單筆或所有樣式、編輯及依網域新增。一般模式另顯示作者，可確認後刪除樣式。新增時可選目前主機或上層網域，清單會排除 `com.tw`、`github.io` 等共用後綴。若網站權限遭拒，請授權後重新載入網頁。
- 自動更新須在選項及個別樣式開啟，並設定更新網址。停用自動更新時仍可手動檢查更新。批次更新可按「停止」，目前這筆完成後即停止。舊安裝站是否仍提供下載，須逐站確認。

### 草稿、版本與資源回收桶

- 停止編輯 500 毫秒後自動儲存草稿。可從管理頁的「復原」繼續編輯或刪除草稿。未完成的程式碼也能保留，正式儲存成功才會移除該份草稿。
- 編輯、匯入取代、重新安裝、手動或自動更新前，先保留原樣式。到「復原 → 版本紀錄」檢視或還原，每個樣式保留最近 20 筆。還原時會先備份目前版本。
- 刪除的樣式移至「資源回收桶」，可用原 ID 還原。永久刪除會一起清除這個樣式的版本紀錄。草稿獨立管理。
- 復原資料只存於本機 IndexedDB `xstyle-recovery`，不變更原本 `xstyle` 的資料庫版本，也不包含在分享或備份檔中。移除擴充套件前，請先儲存需要的草稿並匯出備份。

### 編輯器

- 選好分頁後按「選取元素」，移動滑鼠可反白目標，點擊會回到編輯器並將 CSS 規則加在草稿末端，按 Esc 取消。預設限制在該主機及其子網域；本機檔案使用完整網址。取消勾選即可產生全域規則。只支援頂層文件，不會深入內嵌頁框或 Shadow DOM。網頁結構變動後可能需要重新選取。
- 「適用範圍」可選網域、完整網址、網址前綴、正規表示式或排除條件，將選取的程式碼包成 `@-moz-document` 區塊；未選取時在末端新增區塊。排除條件單獨使用時會套用到其餘所有網址。
- 編輯器支援 CSS 屬性、文件內變數與程式碼片段補全，按 `Ctrl+Space` 可叫出候選清單。點擊十六進位色碼旁的色塊可選色，原本的透明度會保留。可在行號旁摺疊區塊，或使用工具列摺疊、展開、選取下一個相同文字、切換小地圖及全螢幕。按 Esc 離開全螢幕。
- 語法問題清單會標示目前瀏覽器不支援的靜態 CSS 宣告。此提示不會阻止儲存，也不代表其他瀏覽器的支援狀態。
- 選取已開啟的網頁分頁並按「即時預覽」。只在該分頁的頂層頁面暫時套用草稿，仍遵守樣式範圍和全域停用設定。編譯失敗時保留上次成功的預覽；停止預覽或關閉編輯器即可恢復儲存的樣式。重新載入目標分頁後須重新連線。
- 手動更新會逐筆顯示差異，左側為目前版本，右側為下載版本。確認後才寫入比較過的內容；取消可略過該筆。若比較期間樣式已被修改，須重新檢查。排程更新仍依設定自動執行。
- 工具列提供搜尋與取代、跳行、復原、美化及語法問題清單。`Ctrl+S`（macOS 用 `⌘S`）儲存後留在編輯器，保留復原紀錄與 GhostText 連線。首次儲存後網址會改為該樣式的編輯連結，後續儲存更新同一筆。標題前的 `*` 表示仍有未儲存的變更。CSS、Less、SCSS 使用各自的語法分析器，儲存時另由背景編譯確認。美化可復原。
- 在「選項」的「編輯器主題」可選跟隨介面、淺色、深色或具名配色。主編輯器和進階代碼的 CodeMirror 編輯器共用設定，不會改變管理介面的主題。
- 保留舊版 34 個具名主題的設定值，另提供 Dracula、GitHub 和 VS Code 配色，以及 Solarized 的深色版本。舊版 `solarized` 對應淺色，`default` 或無法辨識的值跟隨介面。CodeMirror 6 的語法分類與舊版不同，部分顏色也為了提高文字對比而調整。
- 選項可調整折行、智慧縮排、Tab、字級、鍵盤對應及進階編輯器數量上限。CodeMirror 6 提供預設、Vim、Emacs 和常用 Sublime 快捷鍵。進階下拉選項的代碼超過上限時改用文字區域。「語法檢查延遲（毫秒）」是停止輸入到開始檢查語法的等待時間，預設 500 毫秒。
- 在「選項 → 編輯器設定 → 快捷鍵」按「修改」，再按下組合鍵或 `F1` 至 `F12`。按 `Esc` 取消。可單獨重設或還原目前配置的全部快捷鍵。各種鍵盤對應分開儲存，macOS 與使用 `Ctrl` 的平台也分開。
- 修改和重設時會檢查表內其他功能是否已使用相同按鍵，若有衝突會保留原設定。xStyle 的快捷鍵優先於編輯器內建按鍵。瀏覽器或作業系統保留的按鍵可能無法使用。
- 編輯器工具列「美化」旁的「快捷鍵」只列出目前已設定的 xStyle 快捷鍵。預設配置可用 `Ctrl+G` 或 `Ctrl+J`（macOS 用 `⌘G` 或 `⌘J`）跳行。展開進階代碼後，可用 `Alt+PageUp`、`Alt+PageDown` 在可見的程式碼編輯區之間循環切換。美化預設沒有快捷鍵。

### GhostText

在本機編輯器啟用 [GhostText 協定](https://github.com/GhostText/GhostText/blob/main/PROTOCOL.md)服務，於 xStyle 選項設定連接埠（預設 `4001`）。開啟樣式後按「連線」才會將該份草稿、名稱、語法及選取範圍送往 `localhost`。確認使用的是可信任的本機服務。結束時可中斷連線；要套用變更，請在 xStyle 儲存。若連線失敗，檢查服務、連接埠和瀏覽器的本機存取權限。

## Get this extension

![Firefox Logo](https://cdnjs.cloudflare.com/ajax/libs/browser-logos/42.8.0/firefox/firefox_16x16.png) [Mozilla Add-on](https://addons.mozilla.org/en-US/firefox/addon/xstyle/).

![Chrome Logo](https://cdnjs.cloudflare.com/ajax/libs/browser-logos/42.8.0/chrome/chrome_16x16.png) [Chrome Web Store](https://chrome.google.com/webstore/detail/xstyle/hncgkmhphmncjohllpoleelnibpmccpj).

Install our [self-distributed version](https://github.com/FirefoxBar/xStyle/releases).

#### Install self-distributed version in Chrome

You should download [Administrative Policy Template](http://www.chromium.org/administrators/policy-templates) and install it.

Then, allow Chrome to install local plugins and whitelist the ID for this extension (`dbbjndgnfkbjmciadekfomemdiledmam`).

For more information, see [kafan](http://bbs.kafan.cn/thread-1689765-1-1.html) and [tieba](http://tieba.baidu.com/p/3091171066).

## Contribution

Contribute codes: [Submiting a pull request](https://github.com/FirefoxBar/xStyle/compare)

Translate this extension: [Transifex](https://www.transifex.com/sytec/xstyle/)

Thanks to the following personnel for their contribution:

[8qwe24657913](https://github.com/8qwe24657913) [linusyu](https://github.com/linusyu) [YFdyh000](https://github.com/yfdyh000)

#### Language maintainers

The following are language maintainers, Thanks for their contribution.

If you have any advice on translations, please contact the maintainer(s) directly.

- en: [ShuangYa](https://github.com/sylingd)

- zh-CN: [ShuangYa](https://github.com/sylingd)

- zh-TW: [shyangs](https://github.com/shyangs), [zhtw2013(current)](https://github.com/zhtw2013)

- sv-SE: [Kim](https://github.com/JumpySWE "JumpySWE")

- pt-BR: [Kassio Cruz](https://www.transifex.com/user/profile/kassiocs/)

- ru: [Shychara](https://github.com/vanja-san "Shychara")

- de: [Stone Crusher](https://github.com/stonecrusher "Stone Crusher")

- fr(incomplete): [mikhoul](https://github.com/mikhoul "mikhoul")

## 開發與建置

使用 Node.js 24 及 pnpm 11。未全域安裝 pnpm 時，可將指令中的 `pnpm` 換成 `npx -y pnpm@11`。

```powershell
pnpm install --frozen-lockfile
pnpm typecheck
pnpm check
pnpm test:unit
pnpm build
pnpm test:build
```

`pnpm build` 預設建置 `firefox_v3`，也可執行 `pnpm build:chrome_v3` 或 `pnpm build:firefox_v3`。Chrome 產物在 `dist_chrome_v3/`，Firefox 產物在 `dist_firefox_v3/`，可載入該目錄或其中的 `manifest.json`。開發時執行 `pnpm start`（`chrome_v3`）並載入 `dist_chrome_v3/`。建置不啟動瀏覽器、不簽署、不上傳。

一般 Chrome 建置不指定公鑰。僅在隔離設定檔測試[同 ID 升級](docs/MV3_ASSESSMENT.md#各通路身分核對)時執行 `pnpm build:same-id`，產物另放 `dist_chrome_v3_same_id/`。兩者都使用正式建置模式，只有同 ID 測試版在 `manifest.json` 加入商店公鑰。Firefox 一般建置使用 AMO ID，封裝為 XPI 時改用獨立版 ID。

## Licenses

Copyright © 2005-2014 [Jason Barnabe](https://github.com/JasonBarnabe)

Copyright © 2017-2019 [FirefoxBar Team](http://team.firefoxcn.net)

Open source licensed under [GPLv3](LICENSE).
