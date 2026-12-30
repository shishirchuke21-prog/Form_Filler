import { useState } from 'react'
import { post } from './api.js'

// Django sends the filled PDF as base64 text. Turn it back into a file
// the browser can download.
function pdfLink(base64) {
  const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0))
  return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
}

export default function PdfFiller({ profile, forms }) {
  const [results, setResults] = useState([]) // one per form
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function fillForms() {
    setBusy(true)
    setResults([])
    const done = []
    for (const [i, file] of forms.entries()) {
      setStatus(`Filling ${file.name} (${i + 1} of ${forms.length})...`)
      try {
        const body = new FormData()
        body.append('form', file)
        body.append('profile', JSON.stringify(profile))
        const data = await post('/api/fill/', { body })
        done.push({ ...data, link: pdfLink(data.pdf) })
      } catch (error) {
        done.push({ name: file.name, error: error.message })
      }
      setResults([...done])
    }
    setStatus('Finished. Open each form and check every answer.')
    setBusy(false)
  }

  return (
    <section className="panel">
      <h2>Fill PDF forms</h2>
      <button className="button" disabled={busy || forms.length === 0} onClick={fillForms}>
        Fill my forms
      </button>
      {forms.length === 0 && <p className="status">Add fillable PDF forms in step 2 first.</p>}
      <p className="status" role="status">{status}</p>

      {results.map((result, i) => (
        <div key={i} className="result">
          {result.error ? (
            <p className="status">{result.error}</p>
          ) : (
            <>
              <a className="button" href={result.link} download={result.name}>
                Download {result.name}
              </a>
              <ul className="file-list">
                {result.filled.map((label, j) => <li key={`f${j}`}>Filled: {label}</li>)}
                {result.not_filled.map((label, j) => <li key={`n${j}`}>Not filled: {label}</li>)}
              </ul>
            </>
          )}
        </div>
      ))}
    </section>
  )
}
