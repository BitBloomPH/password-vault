/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />
/// <reference types="vite-plugin-pwa/vue" />

declare const __APP_VERSION__: string
declare const __APP_BUILT_AT__: string

interface ImportMetaEnv {
  /** Public: the site's real address, e.g. https://vault.example.com. Optional. */
  readonly VITE_HOME_ORIGIN?: string
}
