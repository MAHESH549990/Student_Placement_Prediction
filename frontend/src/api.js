// In production, set VITE_API_BASE_URL to the deployed API URL, for example:
// https://your-backend.onrender.com/api
// During local development, Vite's proxy handles the relative /api path.
const API = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");
export function token() {
  return localStorage.getItem("placement_token") || "";
}
export function saveSession(data) {
  localStorage.setItem("placement_token", data.token);
  localStorage.setItem("placement_user", JSON.stringify(data.user));
}
export function clearSession() {
  localStorage.removeItem("placement_token");
  localStorage.removeItem("placement_user");
}
export async function api(path, options = {}) {
  const headers = {
    ...(options.body instanceof FormData
      ? {}
      : { "Content-Type": "application/json" }),
    ...(token() ? { Authorization: `Bearer ${token()}` } : {}),
    ...options.headers,
  };
  let res;
  try {
    res = await fetch(API + path, {
      ...options,
      headers,
      signal: options.signal ?? AbortSignal.timeout(60000),
    });
  } catch (e) {
    throw Error(
      e.name === "TimeoutError"
        ? "The server took too long. Check your saved records before trying again."
        : "Could not reach the server. Check your connection and retry.",
    );
  }
  const data = await res.json().catch(() => {
    throw Error(
      "The server returned an unreadable response. Check the API address and retry.",
    );
  });
  if (!res.ok) {
    if (res.status === 401 && token()) {
      clearSession();
      window.dispatchEvent(new Event("session-expired"));
    }
    throw Error(data.error || "Request failed.");
  }
  return data;
}
export async function download(path, filename) {
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Bearer ${token()}` },
  });
  if (!res.ok) throw Error("Report download failed.");
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
