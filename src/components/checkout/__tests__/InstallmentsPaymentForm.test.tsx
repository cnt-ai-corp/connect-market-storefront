import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { InstallmentProgram } from "@/lib/connect-market/installment-programs";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "ru",
}));

// The page reads the list through its route; the server action is not called from the browser.
const listInstallmentPrograms = vi.fn();
vi.mock("@/lib/data/installments", () => ({
  listInstallmentPrograms: (...args: unknown[]) =>
    listInstallmentPrograms(...args),
}));

import {
  InstallmentsPaymentForm,
  type InstallmentsPaymentFormHandle,
} from "@/components/checkout/InstallmentsPaymentForm";

const fetchMock = vi.fn();

function program(code: string, title: string): InstallmentProgram {
  return {
    program: code,
    title,
    subtitle: "Подзаголовок",
    example: {
      planTitle: "План",
      downPayment: 0,
      markup: 0,
      totalAmount: 1000,
      schedule: [{ n: 1, dueDate: "2027-01-05", amount: 1000 }],
    },
  };
}

const BNPL = program("bnpl", "Первая программа");
const MURABAHA = program("murabaha", "Вторая программа");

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

function renderForm(
  props: {
    amount?: string | null;
    onStart?: (program: string) => Promise<unknown>;
  } = {},
) {
  let handle: InstallmentsPaymentFormHandle | undefined;
  const onStart =
    props.onStart ??
    vi.fn().mockResolvedValue({
      success: false,
      error: "Out of stock",
    });
  const view = render(
    <InstallmentsPaymentForm
      cartId="cart_abc123"
      amount={props.amount === undefined ? "1000.00" : props.amount}
      currency="RUB"
      onReady={(h) => {
        handle = h;
      }}
      onStart={onStart as never}
    />,
  );
  return {
    view,
    onStart,
    confirm: () => {
      if (!handle) throw new Error("form did not register its handle");
      return handle.confirmPayment("ignored");
    },
  };
}

beforeEach(() => {
  listInstallmentPrograms.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("InstallmentsPaymentForm", () => {
  it("registers a handle when it mounts", async () => {
    fetchMock.mockResolvedValue(answer([]));
    const form = renderForm();
    await waitFor(() => expect(form.confirm).toBeTypeOf("function"));
  });

  it("loads the list through the route, not through the server action", async () => {
    fetchMock.mockResolvedValue(answer([BNPL]));
    renderForm();

    await screen.findByText("Первая программа");
    expect(listInstallmentPrograms).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/installments/programs?cart=cart_abc123",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("shows nothing but the reserved space at first, and refuses to start while it loads", async () => {
    fetchMock.mockReturnValue(new Promise(() => {}));
    const form = renderForm();

    expect(screen.queryByRole("status")).toBeNull();
    expect(document.querySelector("[aria-busy='true']")?.className).toContain(
      "min-h-48",
    );
    const result = await form.confirm();

    expect(result).toEqual({ error: "installmentsLoading" });
    expect(form.onStart).not.toHaveBeenCalled();
  });

  it("selects the first program and starts with its code", async () => {
    fetchMock.mockResolvedValue(answer([BNPL, MURABAHA]));
    const form = renderForm();

    await screen.findByText("Первая программа");
    expect((screen.getByDisplayValue("bnpl") as HTMLInputElement).checked).toBe(
      true,
    );
    await form.confirm();

    expect(form.onStart).toHaveBeenCalledWith("bnpl");
  });

  it("starts with the second program when the buyer picks it", async () => {
    fetchMock.mockResolvedValue(answer([BNPL, MURABAHA]));
    const form = renderForm();

    await screen.findByText("Вторая программа");
    screen.getByDisplayValue("murabaha").click();
    await form.confirm();

    expect(form.onStart).toHaveBeenCalledWith("murabaha");
    expect(form.onStart).not.toHaveBeenCalledWith("bnpl");
  });

  it("with no programs, says so and refuses to start, without a request", async () => {
    fetchMock.mockResolvedValue(answer([]));
    const form = renderForm();

    await screen.findByText("installmentsNoPrograms");
    const result = await form.confirm();

    expect(result).toEqual({ error: "installmentsNoPrograms" });
    expect(form.onStart).not.toHaveBeenCalled();
  });

  it("does not open an address that is not https", async () => {
    fetchMock.mockResolvedValue(answer([BNPL]));
    const onStart = vi.fn().mockResolvedValue({
      success: true,
      redirectUrl: "http://pay.example.com/sign",
    });
    const form = renderForm({ onStart });

    await screen.findByText("Первая программа");
    const result = await form.confirm();

    expect(onStart).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ error: "installmentsRedirectFailed" });
  });

  it("returns the start error and opens nothing", async () => {
    fetchMock.mockResolvedValue(answer([BNPL]));
    const form = renderForm();

    await screen.findByText("Первая программа");
    const result = await form.confirm();

    expect(result).toEqual({ error: "Out of stock" });
  });

  it("loads again when the amount changes", async () => {
    fetchMock.mockResolvedValueOnce(answer([BNPL]));
    const { view } = renderForm({ amount: "1000.00" });
    await screen.findByText("Первая программа");

    fetchMock.mockResolvedValueOnce(answer([MURABAHA]));
    view.rerender(
      <InstallmentsPaymentForm
        cartId="cart_abc123"
        amount="2000.00"
        currency="RUB"
        onReady={() => {}}
        onStart={vi.fn() as never}
      />,
    );

    await screen.findByText("Вторая программа");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(
      "/api/installments/programs?cart=cart_abc123",
      expect.anything(),
    );
    expect(screen.queryByText("Первая программа")).toBeNull();
  });

  it("drops a late answer to an earlier amount", async () => {
    const first = deferred<Response>();
    const second = deferred<Response>();
    fetchMock
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { view, onStart } = renderForm({ amount: "1000.00" });

    view.rerender(
      <InstallmentsPaymentForm
        cartId="cart_abc123"
        amount="2000.00"
        currency="RUB"
        onReady={() => {}}
        onStart={onStart as never}
      />,
    );
    second.resolve(answer([MURABAHA]));
    await screen.findByText("Вторая программа");

    first.resolve(answer([BNPL]));
    await Promise.resolve();

    expect(screen.queryByText("Первая программа")).toBeNull();
    expect(
      (screen.getByDisplayValue("murabaha") as HTMLInputElement).checked,
    ).toBe(true);
  });
});
