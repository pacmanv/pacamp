/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SPOTIFY_CLIENT_ID?: string
  readonly VITE_SPOTIFY_REDIRECT_URI?: string
}

/** Present only inside the desktop window. */
interface Window {
  readonly chrome?: { readonly webview?: import('./desktop/desktopBridge').DesktopBridge }
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
