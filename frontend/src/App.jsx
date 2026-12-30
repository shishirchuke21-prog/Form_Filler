import { useState } from 'react'
import { LogoSketch, FolderSketch, FormSketch, HeroSketch } from './Sketches.jsx'
import WebsiteFiller from './WebsiteFiller.jsx'
import ProfileReader from './ProfileReader.jsx'
import PdfFiller from './PdfFiller.jsx'

function DropZone({ step, title, hint, icon, files, onFiles }) {
  const [over, setOver] = useState(false)

  function handleDrop(event) {
    event.preventDefault() // stop the browser opening the file itself
    setOver(false)
    if (onFiles) onFiles([...event.dataTransfer.files])
  }

  return (
    <section
      className={over ? 'dropzone over' : 'dropzone'}
      onDragOver={(event) => { event.preventDefault(); setOver(Boolean(onFiles)) }}
      onDragLeave={() => setOver(false)}
      onDrop={handleDrop}
    >
      {icon}
      <div className="step-number">Step {step}</div>
      <h2>{title}</h2>
      <p className="hint">{hint}</p>

      {onFiles && (
        <input
          className="file-input"
          type="file"
          multiple
          aria-label={title}
          onChange={(event) => onFiles([...event.target.files])}
        />
      )}

      {files.length > 0 && (
        <ul className="file-list">
          {files.map((file, i) => (
            <li key={i}>{file.name}</li>
          ))}
        </ul>
      )}
    </section>
  )
}

function App() {
  const [documents, setDocuments] = useState([])
  const [forms, setForms] = useState([])
  const [profile, setProfile] = useState(null) // what OpenAI found in the documents

  return (
    <main className="page">
      <header className="topbar">
        <LogoSketch />
        Form Filler
      </header>

      <section className="hero">
        <div>
          <h1>Fill forms from your own documents.</h1>
          <p>Drop in your documents and the forms you need. We read the details and fill the forms for you to check.</p>
        </div>
        <HeroSketch />
      </section>

      <div className="steps">
        <DropZone
          step={1}
          title="Your documents"
          hint="Drop or choose files: resume, ID, letters"
          icon={<FolderSketch />}
          files={documents}
          onFiles={setDocuments}
        />
        <DropZone
          step={2}
          title="Forms to fill"
          hint="Fillable PDF forms (Word and scans come later)"
          icon={<FormSketch />}
          files={forms}
          onFiles={setForms}
        />
      </div>

      <ProfileReader documents={documents} profile={profile} setProfile={setProfile} />

      {profile && (
        <>
          <PdfFiller profile={profile} forms={forms} />
          <WebsiteFiller profile={profile} />
        </>
      )}

      <p className="note">
        Please check every answer before you submit a form. The text of your documents is sent to OpenAI to be read. When filling a PDF, OpenAI only sees the form's labels, not your details.
      </p>
    </main>
  )
}

export default App
