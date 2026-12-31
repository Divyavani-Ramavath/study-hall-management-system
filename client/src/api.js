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
  throw createError(response, data);
}

// Gets a file from the server and saves it, as if the user had clicked a download link
export async function downloadFile(path) {
  let response;
  let file = null;

  try {
    response = await fetch(`/api${path}`);
    // An error is sent as JSON, the file itself is not
    file = response.ok ? await response.blob() : await response.json();
  } catch {
    // Handled below
  }
  if (!response?.ok || !file) throw createError(response, file);

  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  // The server chose the file name: attachment; filename="overdue-report-2026-01-31.csv"
  link.download = response.headers.get('Content-Disposition').match(/filename="?([^"]+)"?/)[1];
  link.click();
  // Free the memory, but give the browser time to start the download
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

function createError(response, data) {
  // 401 means "not logged in" (for example, the session expired).
  // AuthContext listens for this event and the Login page appears.
  if (response?.status === 401) window.dispatchEvent(new Event('logged-out'));

  const error = new Error(
    data?.message ?? 'Cannot reach the server. Check the terminal where "npm run dev" is running.'
  );
  error.status = response?.status;
  return error;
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
