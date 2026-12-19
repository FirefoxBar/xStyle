const browserConfig = require('./browser.config.json');
const extensionConfig = require('../../extension.json');

const baseManifest = {
  name: '__MSG_extName__',
  description: '__MSG_description__',
  icons: {
    128: 'images/128.png',
  },
  default_locale: 'en',
  permissions: [
    'storage',
    'contextMenus',
    'webNavigation',
    'scripting',
    'alarms',
  ],
  host_permissions: ['*://*/*', 'file:///*'],
  options_ui: {
    page: 'options.html',
    open_in_tab: true,
  },
  action: {
    default_icon: {
      128: 'images/128.png',
    },
    default_title: '__MSG_extName__',
    default_popup: 'popup.html',
  },
  commands: {
    openManage: {
      description: '__MSG_openManage__',
    },
    styleDisableAll: {
      description: '__MSG_disableAllStyles__',
    },
  },
  content_scripts: [
    {
      matches: ['*://*/*', 'file:///*'],
      run_at: 'document_start',
      all_frames: true,
      js: ['scripts/content-apply.js'],
    },
    {
      matches: [
        '*://*.github.io/*',
        '*://*.gitee.io/*',
        '*://*.firefoxcn.net/*',
        '*://userstyles.org/*',
        '*://freestyler.ws/*',
      ],
      js: ['scripts/content-install.js'],
    },
  ],
};

function getManifest(browser, options) {
  const { packer, dev, version, sameId } = options || {};
  const config = browserConfig[browser];
  if (!config) {
    throw new Error(`Unknown browser target: ${browser}`);
  }
  // copy
  const manifest = JSON.parse(JSON.stringify(baseManifest));
  manifest.manifest_version = 3;

  // background
  if (config.BROWSER_TYPE === 'firefox') {
    manifest.background = {
      scripts: ['scripts/background.js'],
    };
  } else {
    manifest.background = {
      service_worker: 'scripts/background.js',
    };
  }

  if (config.BROWSER_TYPE === 'firefox') {
    const commonGecko = {};
    const ext =
      packer === 'xpi'
        ? extensionConfig.xpi.find(x => x.browser === browser)
        : extensionConfig.amo.find(x => x.browser === browser);
    commonGecko.id = ext.id;
    if (ext.min_version) {
      commonGecko.strict_min_version = ext.min_version;
    }
    commonGecko.data_collection_permissions = {
      required: ['none'],
    };
    manifest.browser_specific_settings = {
      gecko: commonGecko,
    };
  }

  if (config.BROWSER_TYPE === 'chrome') {
    if (packer === 'crx') {
      manifest.update_url =
        'https://ext.firefoxcn.net/xstyle/install/update.xml';
    }
    if ((dev || sameId) && extensionConfig.cws[0]?.public_key) {
      manifest.key = extensionConfig.cws[0].public_key;
    }
  }

  if (version) {
    manifest.version = version;
  }

  return manifest;
}

module.exports = getManifest;
