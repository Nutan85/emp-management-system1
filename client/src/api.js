export function getToken() {
  return localStorage.getItem("kp_token");
}

export async function api(path, { method = "GET", body, formData, timeout } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const options = { method, headers };
  if (formData) {
    options.body = formData;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  const controller = timeout ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeout) : null;
  if (controller) options.signal = controller.signal;

  const baseUrl = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
  if (import.meta.env.DEV) console.log("API BASE URL:", import.meta.env.VITE_API_URL ?? "(same-origin)");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const apiPath = normalizedPath.startsWith("/api")
    ? normalizedPath
    : `/api${normalizedPath}`;
  const targetUrl = `${baseUrl}${apiPath}`;

  let response;
  try {
    response = await fetch(targetUrl, options);
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new Error("The server took too long to respond. Please try again.");
    }
    const isNative = typeof window !== "undefined" && window.Capacitor?.isNativePlatform?.();
    throw new Error(
      isNative
        ? "Cannot reach the KP Industries server. Check your internet connection and try again."
        : "Cannot reach the KP Industries server. Start it on port 5000.",
    );
  } finally {
    if (timer) clearTimeout(timer);
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = data.message || data.error || `HTTP ${response.status}`;
    throw new Error(detail === `HTTP ${response.status}` ? `Request failed (${response.status})` : detail);
  }
  return data;
}
