export function getToken() {
  return localStorage.getItem("kp_token");
}

export async function api(path, { method = "GET", body, formData } = {}) {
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

  const baseUrl = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
  console.log("API BASE URL:", import.meta.env.VITE_API_URL);
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const apiPath = normalizedPath.startsWith("/api")
    ? normalizedPath
    : `/api${normalizedPath}`;
  const targetUrl = `${baseUrl}${apiPath}`;

  let response;
  try {
    response = await fetch(targetUrl, options);
  } catch {
    throw new Error(
      "Cannot reach the KP Industries server. Start it on port 5000.",
    );
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Request failed");
  return data;
}
