import { getDefaultCountry, getDefaultLocale, getStoreUrl } from "@/lib/store";

const COUNTRY = /^[a-z]{2}$/i;
const LOCALE = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i;

export interface RouteParams {
  country: string;
  locale: string;
}

/** The `/{country}/{locale}` prefix of a route, or the store default. */
export function basePathFor({ country, locale }: RouteParams): string {
  return COUNTRY.test(country) && LOCALE.test(locale)
    ? `/${country.toLowerCase()}/${locale}`
    : `/${getDefaultCountry()}/${getDefaultLocale()}`;
}

export function accountPath(basePath: string): string {
  return `${basePath}/account`;
}

export function errorPath(basePath: string): string {
  return `${accountPath(basePath)}?error=connect_id`;
}

/**
 * An absolute URL on the storefront. Built from the configured site URL
 * because the server may listen on an internal host such as 0.0.0.0.
 */
export function siteUrl(path: string, fallbackOrigin: string): URL {
  return new URL(path, getStoreUrl() ?? fallbackOrigin);
}
