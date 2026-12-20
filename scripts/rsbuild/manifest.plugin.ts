import fs from 'node:fs/promises';
import path from 'node:path';
import type { RsbuildPlugin } from '@rsbuild/core';
import getManifest from '../browser-config/get-manifest';

const targetBrowser = String(process.env.TARGET_BROWSER) || 'firefox_v3';

const root = path.join(__dirname, '../..');

const { version } = require(path.join(root, 'package.json'));

async function exists(fullPath: string) {
  try {
    await fs.access(fullPath, fs.constants.R_OK);
    return true;
  } catch (_e) {
    return false;
  }
}

export const pluginManifest = (): RsbuildPlugin => ({
  name: 'plugin-manifest',

  setup(api) {
    let versionText = version;
    let manifest: any;
    const setup = async () => {
      if (manifest) {
        return;
      }
      // 添加 snapshot 版本号
      const forceVersionFile = path.join(__dirname, '../../temp/version.txt');
      const hasForceVersionFile = await exists(forceVersionFile);
      if (hasForceVersionFile) {
        versionText = (
          await fs.readFile(forceVersionFile, { encoding: 'utf8' })
        ).trim();
        console.log(`Got force version: ${versionText}`);
      } else {
        console.log(`No force version at ${forceVersionFile}`);
      }

      // 如果是 tag 触发的 CI，强制使用 tag 的版本号
      if (process.env.GITHUB_REF_TYPE === 'tag') {
        const tagName = process.env.GITHUB_REF_NAME;
        if (/^[0-9]\.[0-9]+\.[0-9]+$/.test(tagName!)) {
          versionText = tagName;
          console.log(`Get version from tagName: ${versionText}`);
        }
      }

      // 自定义输入版本号的 CI
      if (process.env.INPUT_VERSION) {
        versionText = process.env.INPUT_VERSION;
        console.log(`Get version from input: ${versionText}`);
      }

      const isDev = process.env.NODE_ENV === 'development';
      manifest = getManifest(targetBrowser, {
        dev: isDev,
        sameId: process.env.SAME_ID === 'true',
        version: versionText,
      });
    };

    const run = async () => {
      if (!api.context.distPath) {
        return;
      }
      await setup();
      return fs.writeFile(
        path.join(api.context.distPath, 'manifest.json'),
        JSON.stringify(manifest),
      );
    };

    api.onDevCompileDone(() => run());
    api.onAfterBuild(() => run());
  },
});
