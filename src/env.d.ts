declare namespace NodeJS {
  interface ProcessEnv {
    DATABASE_URL: string;
    REDIS_URL: string;
    OWNER_TOKEN?: string;
  }
}

declare module "*.module.css" {
  const classes: Record<string, string>;
  export default classes;
}

declare module "*.txt" {
  const text: string;
  export default text;
}
