/**
 * electron-builder 配置（JS 格式以便提供 sign 的 no-op 函数，
 * 在 Linux 交叉构建 Windows 包时跳过代码签名阶段，无需 wine）。
 */
module.exports = {
  appId: 'com.ovital.offlinewebmap',
  productName: '奥维互动地图离线版',
  copyright: 'Copyright © 2026 OvitalMap Replica',
  files: [
    'index.html',
    'app.js',
    'leaflet.js',
    'leaflet.css',
    'jszip.min.js',
    'main.js',
    'preload.js',
    'README.md',
    'LICENSE.txt',
    'tiles/**/*'
  ],
  directories: {
    output: 'dist',
    buildResources: 'build'
  },
  win: {
    // 关键：在 Linux 主机交叉编译 Windows 包时，提供 no-op 签名函数，跳过需要 wine 的签名阶段
    sign: async (/* options */) => { /* 离线构建，不做代码签名 */ },
    target: [
      { target: 'portable', arch: 'x64' },
      { target: 'zip', arch: 'x64' }
    ],
    artifactName: '${productName}-${version}-${os}-${arch}.${ext}'
  }
};
