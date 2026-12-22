import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { InstallmentProgram } from "@/lib/connect-market/installment-programs";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "ru",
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

describe("InstallmentsPaymentForm", () => {
  beforeEach(() => {
    listInstallmentPrograms.mockReset();
  });

  it("registers a handle when it mounts", async () => {
    listInstallmentPrograms.mockResolvedValue([]);
    const form = renderForm();
    await waitFor(() => expect(form.confirm).toBeTypeOf("function"));
  });

  it("shows the reserved space while the programs load and refuses to start", async () => {
    listInstallmentPrograms.mockReturnValue(new Promise(() => {}));
    const form = renderForm();

    expect(screen.getByRole("status").textContent).toBe("installmentsLoading");
    const result = await form.confirm();

    expect(result).toEqual({ error: "installmentsLoading" });
    expect(form.onStart).not.toHaveBeenCalled();
  });

  it("selects the first program and starts with its code", async () => {
    listInstallmentPrograms.mockResolvedValue([BNPL, MURABAHA]);
    const form = renderForm();

    await screen.findByText("Первая программа");
    expect((screen.getByDisplayValue("bnpl") as HTMLInputElement).checked).toBe(
      true,
    );
    await form.confirm();

    expect(form.onStart).toHaveBeenCalledWith("bnpl");
  });

  it("starts with the second program when the buyer picks it", async () => {
    listInstallmentPrograms.mockResolvedValue([BNPL, MURABAHA]);
    const form = renderForm();

    await screen.findByText("Вторая программа");
    screen.getByDisplayValue("murabaha").click();
    await form.confirm();

    expect(form.onStart).toHaveBeenCalledWith("murabaha");
    expect(form.onStart).not.toHaveBeenCalledWith("bnpl");
  });

  it("with no programs, says so and refuses to start, without a request", async () => {
    listInstallmentPrograms.mockResolvedValue([]);
    const form = renderForm();

    await screen.findByText("installmentsNoPrograms");
    const result = await form.confirm();

    expect(result).toEqual({ error: "installmentsNoPrograms" });
    expect(form.onStart).not.toHaveBeenCalled();
  });

  it("does not open an address that is not https", async () => {
    listInstallmentPrograms.mockResolvedValue([BNPL]);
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
    listInstallmentPrograms.mockResolvedValue([BNPL]);
    const form = renderForm();

    await screen.findByText("Первая программа");
    const result = await form.confirm();

    expect(result).toEqual({ error: "Out of stock" });
  });

  it("loads again when the amount changes", async () => {
    listInstallmentPrograms.mockResolvedValue([BNPL]);
    const { view } = renderForm({ amount: "1000.00" });
    await screen.findByText("Первая программа");

    listInstallmentPrograms.mockResolvedValue([MURABAHA]);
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
    expect(listInstallmentPrograms).toHaveBeenCalledTimes(2);
    expect(listInstallmentPrograms).toHaveBeenLastCalledWith("cart_abc123");
    expect(screen.queryByText("Первая программа")).toBeNull();
  });

  it("drops a late answer to an earlier amount", async () => {
    const first = deferred<InstallmentProgram[]>();
    const second = deferred<InstallmentProgram[]>();
    listInstallmentPrograms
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
    second.resolve([MURABAHA]);
    await screen.findByText("Вторая программа");

    first.resolve([BNPL]);
    await Promise.resolve();

    expect(screen.queryByText("Первая программа")).toBeNull();
    expect(
      (screen.getByDisplayValue("murabaha") as HTMLInputElement).checked,
    ).toBe(true);
  });
});
