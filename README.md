# xStyle

[![Build Status](https://img.shields.io/travis/FirefoxBar/xStyle/master.svg?style=flat-square)](https://travis-ci.org/FirefoxBar/xStyle)
[![GitHub release](https://img.shields.io/github/release/FirefoxBar/xStyle.svg?style=flat-square)](https://github.com/FirefoxBar/xStyle/releases)
[![license](https://img.shields.io/github/license/FirefoxBar/xStyle.svg?style=flat-square)](https://github.com/FirefoxBar/xStyle/blob/master/COPYING)
[![Gitter](https://img.shields.io/gitter/room/FirefoxBar/xStyle.svg?style=flat-square)](https://gitter.im/FirefoxBar/xStyle)

A style manager.

For more documentations, please visit [wiki](https://github.com/FirefoxBar/xStyle/wiki).

## 開發現況

`dev` 採用 WXT、Vite、React 與 Semi UI，目標為 Chrome、Firefox 桌面版 Manifest V3。下方商店連結指向舊版，請用獨立的測試設定檔驗收開發版，先備份既有資料。

另見[接手時的開發進度](docs/DEVELOPMENT_STATUS.md)及 [Manifest V3 升級評估](docs/MV3_ASSESSMENT.md)。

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

- sv-SE: [Kim](https://github.com/JumpySWE 'JumpySWE')

- pt-BR: [Kassio Cruz](https://www.transifex.com/user/profile/kassiocs/)

- ru: [Shychara](https://github.com/vanja-san 'Shychara')

- de: [Stone Crusher](https://github.com/stonecrusher 'Stone Crusher')

- fr(incomplete): [mikhoul](https://github.com/mikhoul 'mikhoul')

## 開發與建置

使用 Node.js 22.12 以上及 pnpm 10。未全域安裝 pnpm 時，可將指令中的 `pnpm` 換成 `npx -y pnpm@10`。

```powershell
pnpm install --frozen-lockfile
pnpm build
```

Chrome 載入 `.output/chrome-mv3/`，Firefox 暫時載入 `.output/firefox-mv3/manifest.json`。也可單獨執行 `pnpm build:chrome` 或 `pnpm build:firefox`。建置不啟動瀏覽器、不簽署、不上傳，舊 `dist/` 不再使用。

一般 Chrome 建置不指定公鑰。僅在隔離設定檔測試[同 ID 升級](docs/MV3_ASSESSMENT.md#各通路身分核對)時執行 `pnpm build:same-id`，產物另放 `.output/chrome-same-id/`。Firefox 使用已核對的獨立版 ID。

## Licenses

Copyright © 2005-2014 [Jason Barnabe](https://github.com/JasonBarnabe)

Copyright © 2017-2019 [FirefoxBar Team](http://team.firefoxcn.net)

Open source licensed under [GPLv3](LICENSE).
