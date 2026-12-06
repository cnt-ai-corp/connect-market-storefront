# Connect Market storefront

This fork of [spree/storefront](https://github.com/spree/storefront) runs Connect Market. Customers sign in only with Connect ID (Zitadel OpenID Connect). There is no email and password form.

## How sign-in works

1. The sign-in, sign-up and wholesale pages show one button, `ConnectIdButton`. It links to `/{country}/{locale}/auth/connect-id/start?return_to=<path>`. On the sign-up page the link adds `mode=create`.
2. The start route creates a random `state` and a PKCE verifier. It stores them, plus the return path, in httpOnly cookies that last 10 minutes. Then it redirects to the authorize endpoint from `${CONNECT_ID_ISSUER}/.well-known/openid-configuration`. In `create` mode the request carries `prompt=create`.
3. Connect ID redirects to `${NEXT_PUBLIC_SITE_URL}/auth/connect-id/callback`. The proxy adds the visitor's country and language to that path, as it does for every page.
4. The callback checks `state`, clears the cookies, and sends `{ provider: "zitadel", code, code_verifier }` to `POST /api/v3/store/auth/login`. Spree's backend redeems the code with the client secret. Provider tokens never reach the storefront or the browser.
5. The storefront stores the Spree tokens and attaches the guest cart, as an email sign-in does. Then it redirects to the return path. If anything fails, the customer lands on `/{country}/{locale}/account?error=connect_id`, which shows a message.

Only same-origin relative paths are accepted as return paths.

## Environment

| Variable | Example | Needed at |
| --- | --- | --- |
| `SPREE_API_URL` | `https://api.market.cnt.me` | build and run (pages are prerendered against Spree) |
| `SPREE_PUBLISHABLE_KEY` | `pk_…` | build and run |
| `NEXT_PUBLIC_SITE_URL` | `https://market.cnt.me` | build and run (`NEXT_PUBLIC_*` values are inlined at build) |
| `CONNECT_ID_ISSUER` | `https://login.cnt.me` | run |
| `CONNECT_ID_CLIENT_ID` | `402769220930109444` | run |

The storefront needs no client secret. Spree's backend holds it and does the token exchange.

The Connect ID application must allow this redirect URI: `https://market.cnt.me/auth/connect-id/callback`.

## Staying close to upstream

Connect ID code lives in new files only:

- `src/lib/connect-id/`
- `src/components/connect-id/`
- `src/app/[country]/[locale]/auth/connect-id/`

The routes sit under `[country]/[locale]` because the upstream proxy redirects every other path there. Placing them at `src/app/auth/` would have meant editing `src/proxy.ts`.

Button text lives in `src/components/connect-id/messages.ts` rather than in `messages/*.json`, so upstream message changes merge cleanly.

Three upstream files were edited, each to replace its email and password form with the button:

- `src/app/[country]/[locale]/(storefront)/account/page.tsx`
- `src/app/[country]/[locale]/(storefront)/account/register/page.tsx`
- `src/app/[country]/[locale]/(wholesale)/wholesale/_components/WholesaleSignInWall.tsx`

To sync with upstream, run `git fetch upstream && git merge upstream/main`. Sign-in conflicts can only appear in those three files. Branding conflicts are listed in the Branding section below.

## Branding

Upstream files edited to show the Connect Market brand. Check these first when merging upstream.

- `public/spree.png`: replaced with the Connect Market logo (500×72). The file name is kept.
- `public/social-image.webp`: replaced with the Connect Market social image (1200×630, WebP).
- `src/app/favicon.ico`: replaced with the Connect Market favicon.
- `public/next.svg`, `public/vercel.svg`, `public/file.svg`, `public/globe.svg`, `public/window.svg`: deleted (unused template files).
- `src/components/layout/Header.tsx` and `src/app/[country]/[locale]/(checkout)/layout.tsx`: logo `width` and `height` changed to 180×26 to match the new logo ratio.
- `src/components/layout/Footer.tsx`: removed the demo-only links and the "Powered by" line.
- `src/components/home/HeroSection.tsx`: removed the demo-only GitHub and quickstart buttons.
- `src/lib/store.ts`: `FALLBACK_STORE_NAME` is "Connect Market".
- `messages/en.json` and `messages/ru.json`: brand copy. `messages/de.json`, `es.json`, `fr.json` and `pl.json` are not changed.
- `src/lib/__tests__/llms-txt.test.ts`, `src/app/[country]/[locale]/(storefront)/page.test.tsx` and `src/components/layout/__tests__/RegionPreferences.test.tsx`: fallback store name in the expected values.

## Packages

The storefront installs `@cnt-ai/market-sdk` under the name `@spree/sdk`, so code keeps importing `@spree/sdk`. The lockfile has no upstream SDK tarball. `@spree/cli` stays a dev dependency from upstream.

To bump the SDK, change the version in the `@spree/sdk` line of `package.json` (for example `"npm:@cnt-ai/market-sdk@^6.0.700"`), then run `pnpm install`.

## Buyer AI apps

The consent page where a shopper allows an AI app (Claude, Cursor) to shop for them. It sits under the authenticated account layout, so signed-out visitors sign in and come back with the query string intact. Both buttons call the Store API consent endpoint and redirect only to the `redirect_uri` the API returns.

- `src/app/[country]/[locale]/(storefront)/account/(authenticated)/agents/authorize/page.tsx`: reads the request and shows the consent or an error.
- `src/app/[country]/[locale]/(storefront)/account/(authenticated)/agents/authorize/ConsentForm.tsx`: the Allow and Deny buttons.
- `src/app/[country]/[locale]/(storefront)/account/(authenticated)/agents/authorize/actions.ts`: the server action that sends the decision.
- `src/lib/connect-market/agent-consent.ts`: the API calls and the redirect check.
- `src/lib/connect-market/__tests__/agent-consent.test.ts`: tests for the query filter and the redirect check.

The AI apps page (`/account/agents`) lists every AI app the shopper has connected, with the connected and last-used dates. Each app has a Disconnect button that asks for confirmation first; disconnecting ends all of that app's access to the shopper's account at once. The page reads the list and revokes apps through `src/lib/connect-market/connected-apps.ts`, which checks the app id before any request is sent. The page lives in `agents/page.tsx`, with `ConnectedAppsList.tsx` and `actions.ts` beside it, and the nav link is in `src/components/account/AccountShell.tsx`.
