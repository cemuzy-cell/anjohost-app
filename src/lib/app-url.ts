// Endereco publicado do app unico Anjo Host. Usado nos links entre modulos.
const fromEnv =
  (import.meta.env?.["VITE_APP_URL"] as string | undefined) ||
  (typeof process !== "undefined" ? process.env?.["APP_URL"] : undefined);
export const APP_URL: string = (
  fromEnv || (typeof window !== "undefined" ? window.location.origin : "https://app.anjohost.com.br")
).replace(/\/$/, "");
