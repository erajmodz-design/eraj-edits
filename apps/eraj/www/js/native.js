/* Native Android plugins. In a desktop browser (preview) these are null and the app falls back to web behaviour. */
const cap = window.Capacitor;
export const isNative = !!cap?.isNativePlatform?.();
const plugin = (name) => (isNative ? cap.registerPlugin(name) : null);

export const App = plugin("App");
export const StatusBar = plugin("StatusBar");
export const Filesystem = plugin("Filesystem");
export const Share = plugin("Share");
export const Media = plugin("Media");
export const Gallery = plugin("Gallery");
export const Proxy = plugin("Proxy");
