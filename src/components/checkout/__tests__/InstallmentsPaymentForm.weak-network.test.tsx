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

const listInstallmentPrograms = vi.fn();
vi.mock("@/lib/data/installments", () => ({
  listInstallmentPrograms: (...args: unknown[]) =>
    listInstallmentPrograms(...args),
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

const onReady = vi.fn<(handle: InstallmentsPaymentFormHandle) => void>();
const onStart = vi.fn();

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

const reload = vi.fn();
const assign = vi.fn();
const originalLocation = window.location;

beforeEach(() => {
  listInstallmentPrograms.mockReset();
  onStart.mockReset();
  onReady.mockClear();
  reload.mockClear();
  assign.mockClear();
  vi.stubGlobal("location", { ...originalLocation, reload, assign });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("InstallmentsPaymentForm when the programs do not load", () => {
  it("shows the load failure and a retry button, never the empty message", async () => {
    listInstallmentPrograms.mockRejectedValue(new Error("boom"));

    renderForm();

    expect(await screen.findByText("installmentsLoadFailed")).toBeTruthy();
    expect(screen.queryByText("installmentsNoPrograms")).toBeNull();
    const retry = screen.getByRole("button", { name: "installmentsRetry" });
    expect(retry.className).toContain("min-h-11");
  });

  it("treats a null answer as a load failure too", async () => {
    listInstallmentPrograms.mockResolvedValue(null);

    renderForm();

    expect(await screen.findByText("installmentsLoadFailed")).toBeTruthy();
    expect(screen.queryByText("installmentsNoPrograms")).toBeNull();
  });

  it("retry loads the list again and shows the programs", async () => {
    listInstallmentPrograms
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce([PROGRAM]);

    renderForm();
    fireEvent.click(
      await screen.findByRole("button", { name: "installmentsRetry" }),
    );

    expect(await screen.findByText("Рассрочка")).toBeTruthy();
    expect(listInstallmentPrograms).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("installmentsLoadFailed")).toBeNull();
  });

  it("confirm reports the load failure while the list is unavailable", async () => {
    listInstallmentPrograms.mockResolvedValue(null);

    renderForm();
    await screen.findByText("installmentsLoadFailed");

    expect(await handle().confirmPayment("ignored")).toEqual({
      error: "installmentsLoadFailed",
    });
    expect(onStart).not.toHaveBeenCalled();
  });

  it("an empty list says so and offers no retry button", async () => {
    listInstallmentPrograms.mockResolvedValue([]);

    renderForm();

    expect(await screen.findByText("installmentsNoPrograms")).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "installmentsRetry" }),
    ).toBeNull();
  });

  it("after 30 s without an answer, shows the failure; retry reloads the page", async () => {
    vi.useFakeTimers();
    listInstallmentPrograms.mockReturnValue(new Promise(() => {}));

    renderForm();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });

    expect(screen.getByText("installmentsLoadFailed")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "installmentsRetry" }));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(listInstallmentPrograms).toHaveBeenCalledTimes(1);
  });
});

describe("InstallmentsPaymentForm when the start call fails", () => {
  it("an exception from onStart shows the unknown-outcome text; a retry that succeeds opens the address", async () => {
    listInstallmentPrograms.mockResolvedValue([PROGRAM]);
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

  it("after 30 s without an answer, onStart gives the timeout text and a late answer is not used", async () => {
    vi.useFakeTimers();
    listInstallmentPrograms.mockResolvedValue([PROGRAM]);
    let finishLate: (value: unknown) => void = () => {};
    onStart.mockReturnValue(
      new Promise((resolve) => {
        finishLate = resolve;
      }),
    );

    renderForm();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    const pending = handle().confirmPayment("ignored");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(await pending).toEqual({ error: "installmentsStartTimeout" });

    finishLate({ success: true, redirectUrl: "https://pay.example/late" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(assign).not.toHaveBeenCalled();
  });
});
