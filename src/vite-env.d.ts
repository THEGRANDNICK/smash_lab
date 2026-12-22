/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Injected by vite.config.ts from package.json's own "version" field — never a secret, see src/logic/version.ts. */
  readonly APP_VERSION?: string
}
