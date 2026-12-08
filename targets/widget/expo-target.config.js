/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'MoneyPadWidget',
  displayName: 'MoneyPad',
  // Ana uygulama: com.ordino.fynpad (değişmez). Widget eklentisi: com.ordino.fynpad.widget
  bundleIdentifier: '.widget',
  deploymentTarget: '15.1',
  entitlements: {
    // Uygulama ile widget yalnızca bu App Group üzerinden, hazır özet metniyle konuşur.
    'com.apple.security.application-groups':
      config.ios.entitlements['com.apple.security.application-groups'],
  },
});
