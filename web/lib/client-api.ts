export async function apiCall(path: string, method: string, body?: unknown) {
  const res = await fetch(`/api/proxy/${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);

  if (res.status === 401) {
    // Intentional full reload: clears stale client state when the session has expired.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = '/login';
    throw new Error('Your session expired. Please log in again.');
  }
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message.join(', ') : data?.message;
    throw new Error(msg ?? `Request failed (${res.status})`);
  }
  return data;
}