/**
 * Centralized runtime environment & basePath helpers.
 * Keeps Production (/) and Developer Mode (/dev/) isolated on the same custom domain.
 */

export type AppEnvironment = 'production' | 'dev';

export const APP_ENV: AppEnvironment =
  process.env.NEXT_PUBLIC_APP_ENV === 'dev' ? 'dev' : 'production';

export const IS_DEV_MODE: boolean = APP_ENV === 'dev';

const rawBasePath = (process.env.NEXT_PUBLIC_BASE_PATH || '').trim().replace(/\/+$/, '');

export const BASE_PATH: string = rawBasePath
  ? rawBasePath.startsWith('/')
    ? rawBasePath
    : `/${rawBasePath}`
  : '';

/**
 * Namespaced localStorage keys so Prod (/) and Dev (/dev/) sessions
 * do not overwrite each other on the same browser origin.
 */
export const AUTH_TOKEN_KEY = IS_DEV_MODE ? 'fc_dev_token' : 'fc_token';
export const AUTH_USER_KEY = IS_DEV_MODE ? 'fc_dev_user' : 'fc_user';

/**
 * Prefix an internal path with BASE_PATH for raw browser navigations
 * (e.g. window.location.href) that do not go through next/link or useRouter.
 */
export function withBasePath(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (!BASE_PATH) return cleanPath;
  if (cleanPath === BASE_PATH || cleanPath.startsWith(`${BASE_PATH}/`)) {
    return cleanPath;
  }
  return `${BASE_PATH}${cleanPath}`;
}

/**
 * Validate redirect query params so post-login navigation only targets
 * internal app routes (prevents open redirects and duplicate BASE_PATH prefixes).
 */
export function sanitizeInternalRedirect(
  rawRedirect: string | null | undefined,
  fallback = '/tai-lieu'
): string {
  if (!rawRedirect) return fallback;
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return fallback;
  }
  if (BASE_PATH && (trimmed === BASE_PATH || trimmed.startsWith(`${BASE_PATH}/`))) {
    const stripped = trimmed.slice(BASE_PATH.length);
    return stripped.startsWith('/') ? stripped : fallback;
  }
  return trimmed;
}
