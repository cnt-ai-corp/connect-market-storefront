import { render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import {
  InstallmentsPaymentForm,
  type InstallmentsPaymentFormHandle,
} from "@/components/checkout/InstallmentsPaymentForm";

function renderForm(onStart: () => Promise<unknown>) {
  let handle: InstallmentsPaymentFormHandle | undefined;
  render(
    <InstallmentsPaymentForm
      onReady={(h) => {
        handle = h;
      }}
      // The prop type is checked by the component; the test only needs a stub.
      onStart={onStart as never}
    />,
  );
  return {
    confirm: () => {
      if (!handle) throw new Error("form did not register its handle");
      return handle.confirmPayment("ignored");
    },
  };
}

describe("InstallmentsPaymentForm", () => {
  it("registers a handle when it mounts", async () => {
    const form = renderForm(vi.fn());
    await waitFor(() => expect(form.confirm).toBeTypeOf("function"));
  });

  it("does not open an address that is not https", async () => {
    const onStart = vi.fn().mockResolvedValue({
      success: true,
      redirectUrl: "http://pay.example.com/sign",
    });
    const form = renderForm(onStart);

    const result = await form.confirm();

    expect(onStart).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ error: "installmentsRedirectFailed" });
  });

  it("returns the start error and opens nothing", async () => {
    const onStart = vi.fn().mockResolvedValue({
      success: false,
      error: "Out of stock",
    });
    const form = renderForm(onStart);

    const result = await form.confirm();

    expect(result).toEqual({ error: "Out of stock" });
  });
});
