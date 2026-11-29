/** True inside the Capacitor Android WebView (the APK serves the bundle from a local https origin). */
export function isAndroidApp(): boolean {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}
