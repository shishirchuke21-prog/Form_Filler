import { useState } from 'react'
import { post } from './api.js'

// Reads the documents once. The profile is then used by the PDF filler
// and by the website agent.
export default function ProfileReader({ documents, profile, setProfile }) {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function readDocuments() {
    setBusy(true)
    setProfile(null)
    setStatus('Reading your documents. This can take a minute.')
    try {
      const form = new FormData()
      for (const file of documents) form.append('source', file)
      const data = await post('/api/upload/', { body: form })
      setProfile(data.profile)
      setStatus('Check these details before you use them.')
    } catch (error) {
      setStatus(error.message)
    }
    setBusy(false)
  }

  // Hand the profile to the browser extension. The extension listens on this
  // page only and answers "form-filler-profile-saved" when it has stored it.
  function sendToExtension() {
    setStatus('Sending to the browser extension...')
    const timer = setTimeout(() => setStatus('The extension did not answer. Is it installed and is this page reloaded?'), 1500)
    function saved(event) {
      if (event.source !== window || event.data?.type !== 'form-filler-profile-saved') return
      clearTimeout(timer)
      window.removeEventListener('message', saved)
      setStatus('Saved in the browser extension. Click into a form field on any website.')
    }
    window.addEventListener('message', saved)
    window.postMessage({ type: 'form-filler-save-profile', profile }, window.location.origin)
  }

  return (
    <section className="panel">
      <h2>Your details</h2>
      <button className="button" disabled={busy || documents.length === 0} onClick={readDocuments}>
        Read my documents
      </button>
      {documents.length === 0 && <p className="status">Add your documents in step 1 first.</p>}
      <p className="status" role="status">{status}</p>

      {profile && (
        <ul className="file-list">
          <li>Name: {profile.full_name || 'not found'}</li>
          <li>Date of birth: {profile.date_of_birth || 'not found'}</li>
          <li>Email: {profile.email || 'not found'}</li>
          <li>Phone: {profile.phone || 'not found'}</li>
          <li>Address: {profile.address || 'not found'}</li>
          {profile.other_facts.map((fact, i) => (
            <li key={i}>{fact.label}: {fact.value}<button onClick={() => navigator.clipboard.writeText(fact.value)}>Copy</button></li>
          ))}
        </ul>
      )}

      {profile && (
        <button className="button secondary" onClick={sendToExtension}>
          Send to browser extension
        </button>
      )}
    </section>
  )
}
