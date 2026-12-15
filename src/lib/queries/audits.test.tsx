import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { useAudits } from "./audits";

vi.mock("@/lib/api", () => ({ api: { get: vi.fn() } }));

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

it.each(["active", "failed"])(
  "actualiza el historial cada segundo hasta el estado %s",
  async (status) => {
    vi.useFakeTimers();
    const client = new QueryClient();
    vi.mocked(api.get)
      .mockResolvedValueOnce([{ status: "running", evaluatedCount: 0 }])
      .mockResolvedValueOnce([{ status: "running", evaluatedCount: 2 }])
      .mockResolvedValue([{ status, evaluatedCount: 2 }]);
    const { result, unmount } = renderHook(() => useAudits("p1"), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await act(() => vi.advanceTimersByTimeAsync(1010));
    expect(result.current.data?.[0].evaluatedCount).toBe(2);
    expect(api.get).toHaveBeenCalledTimes(2);
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(result.current.data?.[0].status).toBe(status);
    expect(api.get).toHaveBeenCalledTimes(3);
    unmount();
    client.clear();
  },
);
