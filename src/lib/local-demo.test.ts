import { afterEach, expect, it, vi } from "vitest";
import { hebraEmail, isLocalDemo } from "./local-demo";

afterEach(() => vi.unstubAllEnvs());

it("requiere desarrollo y los tres servicios del perfil local", () => {
  const host = "127.0.0.1:3000";
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://127.0.0.1:8000");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:9999");
  vi.stubEnv("NODE_ENV", "production");
  expect(isLocalDemo(host)).toBe(false);
  vi.stubEnv("NODE_ENV", "development");
  expect(isLocalDemo(host)).toBe(true);
  expect(isLocalDemo("127.0.0.1:3000.example.test")).toBe(false);
  expect(isLocalDemo(null)).toBe(false);
  vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.test");
  expect(isLocalDemo(host)).toBe(false);
  vi.stubEnv("NEXT_PUBLIC_API_URL", "http://127.0.0.1:8000");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://login.example.test");
  expect(isLocalDemo(host)).toBe(false);
});

it("solo completa los cuatro perfiles del equipo local", () => {
  for (const name of ["Ana", "Bruno", "Carla", "Lucas"]) {
    expect(hebraEmail(name)).toBe(`hebra.${name.toLowerCase()}@insyta.space`);
  }
  for (const value of [null, "Ana@otro.com", "constructor", "Ana "]) {
    expect(hebraEmail(value)).toBeNull();
  }
});
