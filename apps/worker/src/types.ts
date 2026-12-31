export type Bindings = Omit<
  Cloudflare.Env,
  | "APP_ORIGIN"
  | "ENVIRONMENT"
  | "TOKEN_TTL_SECONDS"
  | "JWT_SECRET"
  | "PHOTOS"
  | "AI_GATEWAY_ID"
  | "AI_GATEWAY_GEMINI_ALIASES"
  | "AI_GATEWAY_PROVIDERS"
  | "AI_GATEWAY_ROUTE"
> & {
  PHOTOS?: R2Bucket;
  JWT_SECRET?: string;
  AI_GATEWAY_ID?: string;
  AI_GATEWAY_TOKEN?: string;
  AI_GATEWAY_GEMINI_ALIASES?: string;
  AI_GATEWAY_PROVIDERS?: string | unknown[];
  AI_GATEWAY_ROUTE?: string;
  GEMINI_KEY?: string;
  GEMINI_API_KEY?: string;
  GEMINI_KEYS?: string;
  [key: `GEMINI_KEY${number}`]: string | undefined;
  [key: `GEMINI_KEY_${number}`]: string | undefined;
  [key: `GEMINI_API_KEY_${number}`]: string | undefined;
  APP_ORIGIN: string;
  TRUSTED_ORIGINS?: string;
  ENVIRONMENT?: string;
  TOKEN_TTL_SECONDS?: string;
};

export type SessionUser = {
  id: string;
  shop_id: string | null;
  name: string;
  username: string | null;
  email: string;
  role: "owner" | "technician";
  phone: string | null;
  avatar_key: string | null;
  is_active: number;
};

export type Variables = {
  user: SessionUser;
  sessionId: string;
  requestId: string;
};

export type AppEnv = { Bindings: Bindings; Variables: Variables };
