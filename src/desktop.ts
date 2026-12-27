/**
 * The widget for the computer signs in through the browser: the account server returns here
 * (?desktop=<port>&code=…), and the one-time code goes on to the widget, which waits at that port
 * of the same computer. The code alone is worth nothing: the widget keeps the other half.
 */
export function desktopSignIn(search: string): string | null {
  const q = new URLSearchParams(search), port = Number(q.get("desktop"));
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return null;
  const on = new URLSearchParams();
  for (const k of ["code", "error_description"]) { const v = q.get(k); if (v) on.set(k, v); }
  return on.size ? `http://127.0.0.1:${port}/?${on}` : null;
}
