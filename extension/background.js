// The extension's "back office". Web pages cannot talk to our Django server
// (the browser blocks it), but the extension can, because manifest.json
// lists the server in host_permissions.
//
// content.js sends { type: "match_label", label, keys } here.
// Only the field's label and the NAMES of the profile items travel. No values.

const SERVER = 'http://127.0.0.1:8000/api/match-label/'

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.type !== 'match_label') return

  fetch(SERVER, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label: message.label, keys: message.keys }),
  })
    .then((res) => (res.ok ? res.json() : null))
    .then(reply)
    .catch(() => reply(null)) // Django is not running: just no suggestion

  return true // "I will reply later" (fetch takes time)
})
