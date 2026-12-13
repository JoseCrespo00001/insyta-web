import { webcrypto } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { openRecovery, requestRecovery } from "./recovery";

afterEach(() => {
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("el SDK conserva solo el verificador entre pestañas y descarta la sesión temporal al cambiar la contraseña", async () => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://api.example.invalid");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "prueba");
  const fetchMock = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", fetchMock);
  localStorage.setItem("sesion-normal", "intacta");

  await expect(openRecovery("sin-solicitud")).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
  fetchMock.mockResolvedValueOnce(Response.json({}));
  await requestRecovery("persona@example.invalid");
  const [url, init] = fetchMock.mock.calls[0];
  expect(new URL(String(url)).searchParams.get("redirect_to")).toBe(
    window.location.origin + "/reset-password",
  );
  expect(JSON.parse(String(init?.body)).code_challenge_method).toBe("s256");
  expect(localStorage.length).toBe(2);

  fetchMock.mockResolvedValueOnce(
    Response.json({ message: "Esperá" }, { status: 429 }),
  );
  await expect(
    requestRecovery("persona@example.invalid"),
  ).rejects.toMatchObject({ status: 429 });
  const user = { id: "prueba" };
  fetchMock.mockResolvedValueOnce(
    Response.json({
      user,
      access_token: "temporal",
      refresh_token: "renovacion",
      expires_in: 3600,
      token_type: "bearer",
    }),
  );
  const recovery = await openRecovery("recibido");
  expect(localStorage.length).toBe(1);
  fetchMock.mockResolvedValueOnce(Response.json(user));
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
  await recovery.update("nueva de prueba");
  const [, update] = fetchMock.mock.calls[3];
  expect(update?.method).toBe("PUT");
  expect(new Headers(update?.headers).get("authorization")).toBe(
    "Bearer temporal",
  );
  expect(
    new URL(String(fetchMock.mock.calls[4][0])).searchParams.get("scope"),
  ).toBe("local");
  expect(localStorage.getItem("sesion-normal")).toBe("intacta");
  await expect(openRecovery("recibido")).rejects.toThrow();
  expect(fetchMock).toHaveBeenCalledTimes(5);
});
