import { useState } from 'react'
import { post } from './api.js'

export default function WebsiteFiller({ profile }) {
  const [url, setUrl] = useState('')
  const [result, setResult] = useState(null) // what the agent filled
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  // profile + link -> the agent fills the website
  async function fillWebsite() {
    setBusy(true)
    setResult(null)
    setStatus('A browser window is opening. Go to the form there, then click "Fill this page" in the bottom right corner. Check and submit it yourself, then close the window.')
    try {
      const data = await post('/api/agent/', {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, profile }),
      })
      setResult(data)
      setStatus(data.filled.length > 0 ? 'Finished.' : 'Finished, but no boxes were filled.')
    } catch (error) {
      setStatus(error.message)
    }
    setBusy(false)
  }

  return (
    <section className="panel">
      <h2>Fill a form on a website</h2>

      <label className="link-label" htmlFor="link">Link to the form</label>
      <input
        id="link"
        className="link-input"
        type="url"
        placeholder="https://"
        value={url}
        onChange={(event) => setUrl(event.target.value)}
      />
      <button className="button" disabled={busy || !url} onClick={fillWebsite}>
        Open this website
      </button>

      <p className="status" role="status">{status}</p>

      {result && (
        <ul className="file-list">
          {result.filled.map((box, i) => (
            <li key={i}>Filled: {box.label} = {box.value}</li>
          ))}
          {result.missing.map((label, i) => (
            <li key={i}>Not filled: {label}</li>
          ))}
        </ul>
      )}
    </section>
  )
}
