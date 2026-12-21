// Wo die App läuft: Fassung ohne Server (Seite auf claude.ai, nur gegen Computer), Android-App, iPhone/iPad.
export const isSolo = (w) => !!(w && w.ZST_SOLO);
const isAndroidApp = (ua) => /ZauberstichApp\//.test(ua || '');
// iPadOS meldet sich als Mac, hat aber einen Touchscreen.
const isIOS = (ua, platform, touch) => /iPhone|iPad|iPod/.test(ua || '') || (platform === 'MacIntel' && touch > 1);

// Download-Link der Android-App: nur wo er nützt (Android-Browser, Computer zum Weitergeben).
export const showApkLink = ({ solo, ua, platform, touch }) => !solo && !isAndroidApp(ua) && !isIOS(ua, platform, touch);
