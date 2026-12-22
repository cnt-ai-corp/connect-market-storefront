import "@testing-library/jest-dom/vitest";
import { vi } from "vitest";

// jsdom does not implement scrollIntoView, and pages call it after a failed
// payment. Tests that check the call replace it with their own spy.
if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}

// next-intl/server only runs as a React Server Component: translate from the
// real message files instead. A test can still mock it its own way.
vi.mock("next-intl/server", async () => {
  // The actual module: some tests mock `next-intl` for their components.
  const { createTranslator } =
    await vi.importActual<typeof import("next-intl")>("next-intl");
  const { loadMessages } = await import("@/i18n/locales");
  return {
    getTranslations: async ({
      locale,
      namespace,
    }: {
      locale: "ru";
      namespace: "actionErrors";
    }) =>
      createTranslator({
        locale,
        messages: await loadMessages(locale),
        namespace,
      }),
  };
});

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    prefetch: vi.fn(),
  }),
  usePathname: () => "/us/en",
  useSearchParams: () => new URLSearchParams(),
}));

// Mock next/headers
vi.mock("next/headers", () => ({
  cookies: () => ({
    get: vi.fn(),
    set: vi.fn(),
    delete: vi.fn(),
  }),
  headers: () => new Map(),
}));

// Mock next/image → plain <img>
vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    const {
      fill,
      priority,
      fetchPriority,
      blurDataURL,
      placeholder,
      unoptimized,
      ...rest
    } = props;
    // biome-ignore lint/performance/noImgElement: test mock for next/image
    // biome-ignore lint/a11y/useAltText: test mock passes through all props including alt
    return <img {...rest} />;
  },
}));

// Mock next/link → plain <a>
vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...rest
  }: {
    children: React.ReactNode;
    href: string;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
