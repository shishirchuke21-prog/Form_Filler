// Send something to Django and return its JSON reply.
// If Django says there was a problem, throw an error with its message.
export async function post(path, options) {
  const res = await fetch(path, { method: 'POST', ...options })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || 'Something went wrong. See the Django terminal.')
  return data
}
