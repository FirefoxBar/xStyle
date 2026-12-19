const browserConfig = require('./browser.config.json');

function getOutputFile(browserKey, version, extension) {
  return `xStyle-${version}-${browserConfig[browserKey].MANIFEST_VER}.${extension}`;
}

function getDistDir(browser) {
  if (browser === 'chrome_v3' && process.env.SAME_ID === 'true') {
    return 'dist_chrome_v3_same_id';
  }
  return ['dist', browser].join('_');
}

module.exports = {
  getOutputFile,
  getDistDir,
};
