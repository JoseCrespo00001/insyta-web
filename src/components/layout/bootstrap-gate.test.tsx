import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api, ApiError } from "@/lib/api";
import { BootstrapGate } from "./bootstrap-gate";

vi.mock("@/utils/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getSession: async () => ({ data: { session: { user: { id: "u1" } } } }),
    },
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

function setup() {
  const client = new QueryClient();
  const post = vi.spyOn(api, "post").mockResolvedValue({});
  const get = vi
    .spyOn(api, "get")
    .mockResolvedValue({ userId: "u1", role: "owner" });
  const mount = () =>
    render(
      <QueryClientProvider client={client}>
        <BootstrapGate />
      </QueryClientProvider>,
    );
  return { get, post, mount, client };
}

it("reutiliza /me y no repite el alta de la organización al navegar", async () => {
  const { client, post, mount } = setup();
  client.setQueryData(["me"], { userId: "u1", role: "reader" });
  mount();
  await waitFor(() => expect(client.isFetching()).toBe(0));
  await Promise.resolve();
  expect(post).not.toHaveBeenCalled();
});

it("intenta una sola recuperación de la sesión sin organización", async () => {
  const { get, post, mount } = setup();
  get.mockRejectedValue(new ApiError(403, "Sin organización"));
  mount();
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  expect(post).toHaveBeenCalledOnce();
  expect(post).toHaveBeenCalledWith("/api/v1/auth/bootstrap");
});

it("no crea una organización ante un rechazo de la organización elegida", async () => {
  sessionStorage.setItem("insyta:org:u1", "equipo");
  const { get, post, mount, client } = setup();
  get.mockRejectedValue(new ApiError(403, "Organización no disponible."));
  mount();
  await waitFor(() => expect(client.isFetching()).toBe(0));
  await Promise.resolve();
  expect(post).not.toHaveBeenCalled();
});
