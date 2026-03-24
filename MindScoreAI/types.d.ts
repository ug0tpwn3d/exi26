/// <reference types="next" />

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      NEXT_PUBLIC_API_URL?: string
      NEXT_PUBLIC_ANALYTICS_KEY?: string
   
    }
  }
}

declare module '*.css' {
  const classes: { readonly [key: string]: string }
  export default classes
}

export {}
