// The small window that opens when you click the extension's icon.
const status = document.getElementById('status')
const ai = document.getElementById('ai')
const clear = document.getElementById('clear')

async function refresh() {
  const { profile, useAI } = await chrome.storage.local.get(['profile', 'useAI'])
  status.textContent = profile
    ? `Details loaded for ${profile.full_name || 'you'}. Click into a form field to see suggestions.`
    : 'No details yet. Open Form Filler (localhost:5173), read your documents, then click "Send to browser extension".'
  ai.checked = useAI !== false
  clear.disabled = !profile
}

ai.addEventListener('change', () => chrome.storage.local.set({ useAI: ai.checked }))
clear.addEventListener('click', async () => {
  await chrome.storage.local.remove('profile')
  refresh()
})

refresh()
