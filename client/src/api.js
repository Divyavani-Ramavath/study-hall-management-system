// One helper for every call to the server. Use it instead of fetch().
// Example: const data = await api('/auth/me');
export async function api(path, options) {
  let response;
  let data = null;

  try {
    response = await fetch(`/api${path}`, options);
    data = await response.json();
  } catch {
    // No answer, or an answer that is not JSON: handled below
  }

  if (response?.ok && data) return data;

  // 401 means "not logged in" (for example, the session expired).
  // AuthContext listens for this event and the Login page appears.
  if (response?.status === 401) window.dispatchEvent(new Event('logged-out'));

  const error = new Error(
    data?.message ?? 'Cannot reach the server. Check the terminal where "npm run dev" is running.'
  );
  error.status = response?.status;
  throw error;
}

// These two send data as JSON. POST creates something, PUT updates it.
// Example: await postJson('/auth/login', { username, password });
export function postJson(path, body = {}) {
  return sendJson('POST', path, body);
}

export function putJson(path, body = {}) {
  return sendJson('PUT', path, body);
}

function sendJson(method, path, body) {
  return api(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
