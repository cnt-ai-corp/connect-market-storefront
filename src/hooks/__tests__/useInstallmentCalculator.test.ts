import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useInstallmentCalculator } from "../useInstallmentCalculator";

const ROWS_A = [{ variant_id: "variant_aaa111", quantity: 1 }];
const ROWS_B = [{ variant_id: "variant_bbb222", quantity: 2 }];

function option(program: string) {
  return {
    program,
    title: "Тестовая программа",
    downPayment: 0,
    installments: 2,
    interval: null,
    regularPayment: 100000,
    markup: 0,
    totalAmount: 200000,
  };
}

function response(body: unknown, ok = true): Response {
  return { ok, json: async () => body } as unknown as Response;
}

interface Pending {
  body: string;
  resolve: (value: Response) => void;
}

describe("useInstallmentCalculator", () => {
  const pending: Pending[] = [];
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    pending.length = 0;
    fetchMock.mockReset();
    fetchMock.mockImplementation(
      (_url: string, init: { body: string }) =>
        new Promise<Response>((resolve) => {
          pending.push({ body: init.body, resolve });
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("waits 300 ms after the rows, then asks once with only variant_id and quantity", () => {
    renderHook(() => useInstallmentCalculator(ROWS_A, true));

    act(() => {
      vi.advanceTimersByTime(299);
    });
    expect(fetchMock).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/installments/calculator");
    expect(JSON.parse(pending[0].body)).toEqual({ items: ROWS_A });
  });

  it("clears the old amounts at once and ignores a late answer to the old rows", async () => {
    const { result, rerender } = renderHook(
      ({ rows }) => useInstallmentCalculator(rows, true),
      { initialProps: { rows: ROWS_A } },
    );
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(pending).toHaveLength(1);

    await act(async () => {
      pending[0].resolve(
        response({ validUntil: null, options: [option("first")] }),
      );
    });
    expect(result.current?.options[0].program).toBe("first");

    rerender({ rows: ROWS_B });
    expect(result.current).toBeNull();

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(pending).toHaveLength(2);

    await act(async () => {
      pending[1].resolve(
        response({ validUntil: null, options: [option("second")] }),
      );
    });
    expect(result.current?.options[0].program).toBe("second");
  });

  it("does not show a late first answer after the rows changed", async () => {
    const { result, rerender } = renderHook(
      ({ rows }) => useInstallmentCalculator(rows, true),
      { initialProps: { rows: ROWS_A } },
    );
    act(() => {
      vi.advanceTimersByTime(300);
    });

    rerender({ rows: ROWS_B });
    act(() => {
      vi.advanceTimersByTime(300);
    });

    await act(async () => {
      pending[0].resolve(
        response({ validUntil: null, options: [option("late")] }),
      );
    });
    expect(result.current).toBeNull();
  });

  it("asks nothing when disabled", () => {
    const { result } = renderHook(() =>
      useInstallmentCalculator(ROWS_A, false),
    );

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current).toBeNull();
  });

  it("returns null for an empty list or an error, and does not retry", async () => {
    const { result } = renderHook(() => useInstallmentCalculator(ROWS_A, true));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    await act(async () => {
      pending[0].resolve(response({ validUntil: null, options: [] }, false));
    });
    expect(result.current).toBeNull();

    act(() => {
      vi.advanceTimersByTime(60000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks again when validUntil has passed and the tab becomes visible", async () => {
    const { result } = renderHook(() => useInstallmentCalculator(ROWS_A, true));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    const validUntil = new Date(Date.now() + 60000).toISOString();
    await act(async () => {
      pending[0].resolve(response({ validUntil, options: [option("first")] }));
    });
    expect(result.current?.validUntil).toBe(validUntil);

    act(() => {
      vi.advanceTimersByTime(61000);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
