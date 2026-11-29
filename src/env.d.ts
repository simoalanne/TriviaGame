declare namespace NodeJS {
  interface ProcessEnv {
    DATABASE_URL: string;
    OWNER_TOKEN?: string;
  }
}

declare module "*.css";

declare module "*.txt" {
  const text: string;
  export default text;
}

declare module "*.woff2" {
  const path: string;
  export default path;
}
