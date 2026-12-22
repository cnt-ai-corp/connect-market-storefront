import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InstallmentProgram } from "@/lib/connect-market/installment-programs";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "ru",
}));

vi.mock("@/components/installments/InstallmentOption", () => ({
  InstallmentOption: ({ title }: { title: string }) => <div>{title}</div>,
}));

vi.mock("@/lib/data/installments", () => ({
  listInstallmentPrograms: vi.fn(),
}));

import {
  InstallmentsPaymentForm,
  type InstallmentsPaymentFormHandle,
} from "@/components/checkout/InstallmentsPaymentForm";

const PROGRAM = {
  program: "bnpl",
  title: "Рассрочка",
  subtitle: "Подзаголовок",
  example: {
    planTitle: "План",
    downPayment: 0,
    markup: 0,
    totalAmount: 1000,
    schedule: [],
  },
} as InstallmentProgram;

const LATE = { ...PROGRAM, program: "late", title: "Поздний ответ" };

const onReady = vi.fn<(handle: InstallmentsPaymentFormHandle) => void>();
const onStart = vi.fn();
const fetchMock = vi.fn();
const assign = vi.fn();
const originalLocation = window.location;

function renderForm() {
  return render(
    <InstallmentsPaymentForm
      cartId="cart_abc123"
      amount="1000.00"
      currency="RUB"
      onReady={onReady}
      onStart={onStart}
    />,
  );
}

function handle(): InstallmentsPaymentFormHandle {
  const last = onReady.mock.calls.at(-1);
  if (!last) throw new Error("form did not register its handle");
  return last[0];
}

function answer(programs: InstallmentProgram[]): Response {
  return Response.json({ programs });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

/** Moves the fake clock on and lets the effects it starts run. */
async function passTime(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/**
 * Presses Pay inside act, so the form's timers start before the clock moves on.
 * Returns the pending result in a box, so the call does not wait for it.
 */
async function pressPay(): Promise<{ result: Promise<unknown> }> {
  const box: { result: Promise<unknown> } = { result: Promise.resolve() };
  await act(async () => {
    box.result = handle().confirmPayment("ignored");
  });
  return box;
}

function signalOf(call: number): AbortSignal {
  const init = fetchMock.mock.calls[call]?.[1] as RequestInit | undefined;
  if (!init?.signal) throw new Error("the load call has no signal");
  return init.signal;
}

beforeEach(() => {
  onReady.mockClear();
  onStart.mockReset();
  fetchMock.mockReset();
  assign.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("location", { ...originalLocation, assign });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("InstallmentsPaymentForm when the programs do not load", () => {
  it("shows the load failure and a retry button, never the empty message", async () => {
    fetchMock.mockRejectedValue(new Error("boom"));

    renderForm();

    expect(await screen.findByText("installmentsLoadFailed")).toBeTruthy();
    expect(screen.queryByText("installmentsNoPrograms")).toBeNull();
    const retry = screen.getByRole("button", { name: "installmentsRetry" });
    expect(retry.className).toContain("min-h-11");
  });

  it("treats an answer that is not 200 as a load failure too", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }));

    renderForm();

    expect(await screen.findByText("installmentsLoadFailed")).toBeTruthy();
    expect(screen.queryByText("installmentsNoPrograms")).toBeNull();
  });

  it("treats a body without a list as a load failure", async () => {
    fetchMock.mockResolvedValue(Response.json({ programs: "nope" }));

    renderForm();

    expect(await screen.findByText("installmentsLoadFailed")).toBeTruthy();
  });

  it("retry loads the list again and shows the programs", async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(answer([PROGRAM]));

    renderForm();
    fireEvent.click(
      await screen.findByRole("button", { name: "installmentsRetry" }),
    );

    expect(await screen.findByText("Рассрочка")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("installmentsLoadFailed")).toBeNull();
  });

  it("confirm reports the load failure while the list is unavailable", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 503 }));

    renderForm();
    await screen.findByText("installmentsLoadFailed");

    expect(await handle().confirmPayment("ignored")).toEqual({
      error: "installmentsLoadFailed",
    });
    expect(onStart).not.toHaveBeenCalled();
  });

  it("an empty list says so and offers no retry button", async () => {
    fetchMock.mockResolvedValue(answer([]));

    renderForm();

    expect(await screen.findByText("installmentsNoPrograms")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "installmentsRetry" }),
    ).toBeNull();
  });

  describe("on a slow connection", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    it("goes from the reserved space to the skeleton, then to the slow text and retry, then to the failure at 15 s", async () => {
      fetchMock.mockReturnValue(new Promise(() => {}));
      renderForm();

      expect(screen.queryByRole("status")).toBeNull();

      await passTime(1000);
      expect(screen.getByRole("status").textContent).toBe(
        "installmentsLoading",
      );
      expect(document.querySelector("[aria-busy='true']")?.className).toContain(
        "animate-pulse",
      );

      await passTime(5000);
      expect(screen.getByRole("status").textContent).toBe("connectionSlow");
      expect(
        document.querySelector("[aria-busy='true']")?.className,
      ).not.toContain("animate-pulse");
      expect(
        screen.getByRole("button", { name: "installmentsRetry" }),
      ).toBeTruthy();
      expect(screen.queryByText("installmentsLoadFailed")).toBeNull();

      await passTime(9000);
      expect(screen.getByText("installmentsLoadFailed")).toBeTruthy();
      expect(signalOf(0).aborted).toBe(true);
    });

    it("gives up on a request that ignores the abort and never answers", async () => {
      fetchMock.mockReturnValue(new Promise(() => {}));
      renderForm();

      await passTime(15000);

      expect(screen.getByText("installmentsLoadFailed")).toBeTruthy();
    });

    it("retry cancels the earlier request, and its late answer is not shown", async () => {
      const first = deferred<Response>();
      fetchMock
        .mockReturnValueOnce(first.promise)
        .mockResolvedValueOnce(answer([PROGRAM]));

      renderForm();
      await passTime(6000);
      fireEvent.click(
        screen.getByRole("button", { name: "installmentsRetry" }),
      );

      expect(signalOf(0).aborted).toBe(true);
      await passTime(0);
      expect(screen.getByText("Рассрочка")).toBeTruthy();

      first.resolve(answer([LATE]));
      await passTime(0);
      expect(screen.queryByText("Поздний ответ")).toBeNull();
      expect(screen.getByText("Рассрочка")).toBeTruthy();
    });

    it("unmounting while the list loads cancels the request", async () => {
      fetchMock.mockReturnValue(new Promise(() => {}));
      const { unmount } = renderForm();

      unmount();

      expect(signalOf(0).aborted).toBe(true);
    });
  });
});

describe("InstallmentsPaymentForm when the start call fails", () => {
  it("an exception from onStart shows the unknown-outcome text; a retry that succeeds opens the address", async () => {
    fetchMock.mockResolvedValue(answer([PROGRAM]));
    onStart.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce({
      success: true,
      redirectUrl: "https://pay.example/session",
    });

    renderForm();
    await screen.findByText("Рассрочка");

    expect(await handle().confirmPayment("ignored")).toEqual({
      error: "installmentsStartUnknown",
    });
    expect(assign).not.toHaveBeenCalled();

    expect(await handle().confirmPayment("ignored")).toEqual({});
    expect(assign).toHaveBeenCalledWith("https://pay.example/session");
  });

  describe("on a slow connection", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    it("after 30 s without an answer, onStart gives the timeout text and a late answer is not used", async () => {
      fetchMock.mockResolvedValue(answer([PROGRAM]));
      let finishLate: (value: unknown) => void = () => {};
      onStart.mockReturnValue(
        new Promise((resolve) => {
          finishLate = resolve;
        }),
      );

      renderForm();
      await passTime(0);

      const { result } = await pressPay();
      await passTime(30000);
      expect(await result).toEqual({ error: "installmentsStartTimeout" });

      finishLate({ success: true, redirectUrl: "https://pay.example/late" });
      await passTime(0);
      expect(assign).not.toHaveBeenCalled();
    });

    it("while the start call waits, shows the slow text at 6 s and the checking text at 15 s; onStart runs once", async () => {
      fetchMock.mockResolvedValue(answer([PROGRAM]));
      onStart.mockReturnValue(new Promise(() => {}));

      renderForm();
      await passTime(0);
      await pressPay();

      await passTime(5000);
      expect(screen.queryByText("connectionSlow")).toBeNull();

      await passTime(1000);
      expect(screen.getByRole("status").textContent).toBe("connectionSlow");

      await passTime(9000);
      expect(screen.getByRole("status").textContent).toBe(
        "installmentsCheckingResult",
      );
      expect(onStart).toHaveBeenCalledTimes(1);
    });

    it("after the page is asked to open the address, shows a plain link to that address at 6 s; going back removes it", async () => {
      fetchMock.mockResolvedValue(answer([PROGRAM]));
      onStart.mockResolvedValue({
        success: true,
        redirectUrl: "https://pay.example/session",
      });

      renderForm();
      await passTime(0);
      const { result } = await pressPay();
      expect(await result).toEqual({});
      expect(assign).toHaveBeenCalledWith("https://pay.example/session");

      await passTime(5000);
      expect(screen.queryByText("installmentsContinue")).toBeNull();

      await passTime(1000);
      const link = screen.getByRole("link", { name: "installmentsContinue" });
      expect(link.getAttribute("href")).toBe("https://pay.example/session");
      expect(link.className).toContain("pointer-events-auto");

      const pageShow = new Event("pageshow");
      Object.defineProperty(pageShow, "persisted", { value: true });
      act(() => {
        window.dispatchEvent(pageShow);
      });
      expect(screen.queryByRole("link")).toBeNull();
      expect(screen.queryByRole("status")).toBeNull();
    });
  });
});
