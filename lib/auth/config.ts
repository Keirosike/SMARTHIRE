export function authUrl(path: string) {
  return new URL(path, new URL(process.env.APP_ORIGIN ?? "http://localhost:3000").origin);
}

export function authCookie(name: string) {
  const secure = authUrl("/").protocol === "https:";
  return {
    name: secure ? `__Host-smarthire-${name}` : `smarthire-${name}`,
    options: { httpOnly: true, secure, sameSite: "lax", path: "/" } as const,
  };
}
