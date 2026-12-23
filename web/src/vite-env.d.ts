/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GYM_ID?: string;
  readonly VITE_DEMO?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.module.css' {
  const classes: Record<string, string>;
  export default classes;
}
