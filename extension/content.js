// content.js runs inside every web page you open.
//
// When you click into a field:
//   1. read the field's label ("Email address", "Mobile", ...)
//   2. Version 1: keyword rules find the matching detail (instant, no AI)
//   3. Version 2: no rule fits -> ask our Django server, which asks GPT.
//      Only the label and the NAMES of your details are sent, never the values.
//   4. show a small box under the field: click Fill or Copy.
// Nothing is filled until you click, and nothing is ever submitted.

(() => {
  // ---------- 0. The profile, kept inside Chrome ----------
  let profile = null
  let useAI = true

  chrome.storage.local.get(['profile', 'useAI']).then((saved) => {
    profile = saved.profile || null
    useAI = saved.useAI !== false
  })
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.profile) profile = changes.profile.newValue || null
    if (changes.useAI) useAI = changes.useAI.newValue !== false
  })

  // ---------- 1. Your details, as a list of items ----------
  // Sensitive items (tax, bank, passport...) are never filled with one click
  // and are shown hidden. You can still Copy them.
  const SENSITIVE = /tax|tfn|bank|account|bsb|passport|licen[cs]e (no|number)|card|medicare|social security|ssn|\bpin\b/i

  function profileItems() {
    if (!profile) return []
    const items = [
      { key: 'full_name', description: 'Full name (first, middle and last)', value: profile.full_name },
      { key: 'date_of_birth', description: 'Date of birth', value: profile.date_of_birth },
      { key: 'email', description: 'Email address', value: profile.email },
      { key: 'phone', description: 'Phone number', value: profile.phone },
      { key: 'address', description: 'Home address (street, suburb, state, postcode)', value: profile.address },
    ]
    ;(profile.other_facts || []).forEach((fact, i) => {
      items.push({ key: `fact_${i}`, description: fact.label, value: fact.value })
    })
    return items
      .filter((item) => item.value)
      .map((item) => ({ ...item, sensitive: SENSITIVE.test(item.description) }))
  }

  // ---------- 2. Change a value into the shape the field wants ----------
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

  function readDate(text) {
    let m = text.match(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/) // 1995-05-12
    if (m) return { y: m[1], mo: m[2], d: m[3] }
    m = text.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/) // 12/05/1995 (day first, like Australia)
    if (m) return { d: m[1], mo: m[2], y: m[3] }
    m = text.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\.?,?\s+(\d{4})/i) // 12 May 1995
    if (m && MONTHS.includes(m[2].slice(0, 3).toLowerCase())) {
      return { d: m[1], mo: MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, y: m[3] }
    }
    m = text.match(/([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i) // May 12, 1995
    if (m && MONTHS.includes(m[1].slice(0, 3).toLowerCase())) {
      return { d: m[2], mo: MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, y: m[3] }
    }
    return null
  }

  const two = (n) => String(n).padStart(2, '0')

  function change(value, transform) {
    const words = value.trim().split(/\s+/)
    if (transform === 'first_name') return words[0]
    if (transform === 'last_name') return words[words.length - 1]
    if (transform === 'middle_names') return words.slice(1, -1).join(' ')
    if (transform.startsWith('date_')) {
      const date = readDate(value)
      if (!date) return value
      if (transform === 'date_mm/dd/yyyy') return `${two(date.mo)}/${two(date.d)}/${date.y}`
      if (transform === 'date_yyyy-mm-dd') return `${date.y}-${two(date.mo)}-${two(date.d)}`
      return `${two(date.d)}/${two(date.mo)}/${date.y}`
    }
    if (transform === 'digits_only') return value.replace(/\D/g, '')
    if (transform === 'before_first_comma') return value.split(',')[0].trim()
    if (transform === 'suburb') {
      const after = value.includes(',') ? value.split(',').slice(1).join(',') : ''
      return after.replace(/\b\d{4}\b/g, '').replace(/\b(NSW|VIC|QLD|SA|WA|TAS|NT|ACT)\b/gi, '').replace(/^[\s,]+|[\s,]+$/g, '')
    }
    if (transform === 'postcode') {
      const found = value.match(/\b\d{4,5}\b/g)
      return found ? found[found.length - 1] : ''
    }
    return value // as_is
  }

  // ---------- 3. Which fields we help with, and what they are called ----------
  const TEXT_TYPES = ['', 'text', 'email', 'tel', 'date', 'number', 'search', 'url']

  function helpsWith(el) {
    if (el.disabled || el.readOnly) return false
    const auto = (el.getAttribute('autocomplete') || '').toLowerCase()
    if (/cc-|one-time-code|password/.test(auto)) return false // cards, codes, passwords: never
    if (el instanceof HTMLTextAreaElement) return true
    return el instanceof HTMLInputElement && TEXT_TYPES.includes(el.type)
  }

  const textOf = (node) => (node ? node.textContent.replace(/\s+/g, ' ').trim() : '')

  // The words a person would read next to the field.
  function labelOf(el) {
    const parts = []
    if (el.labels) for (const label of el.labels) parts.push(textOf(label))
    const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
    for (const id of ids) parts.push(textOf(document.getElementById(id)))
    parts.push(el.getAttribute('aria-label') || '', el.placeholder || '', el.title || '')
    let label = parts.filter(Boolean).join(' / ')
    if (!label) {
      // No proper label: use the text just before the field, if it is short.
      const box = el.closest('div, td, p, li, fieldset')
      const nearby = textOf(box)
      if (nearby && nearby.length < 120) label = nearby
    }
    return label.slice(0, 200)
  }

  // Everything we know about the field, as plain lowercase words, for the rules.
  function wordsOf(el, label) {
    const raw = [label, el.name, el.id, el.getAttribute('autocomplete')].join(' ')
    return raw
      .replace(/([a-z])([A-Z])/g, '$1 $2') // firstName -> first Name
      .replace(/[_\-[\].]+/g, ' ')
      .toLowerCase()
  }

  function dateFormatFor(el, words) {
    if (el.type === 'date') return 'date_yyyy-mm-dd' // date pickers always want 1995-05-12
    if (/mm ?\/ ?dd/.test(words)) return 'date_mm/dd/yyyy'
    if (/yyyy ?- ?mm/.test(words)) return 'date_yyyy-mm-dd'
    return 'date_dd/mm/yyyy'
  }

  // ---------- 4. Version 1: keyword rules ----------
  // Checked from top to bottom. The first rule that fits wins.
  const RULES = [
    { key: 'full_name', transform: 'first_name', auto: ['given-name'], words: /first ?name|given ?name|forename|\bfname\b/ },
    { key: 'full_name', transform: 'last_name', auto: ['family-name'], words: /last ?name|surname|family ?name|\blname\b/ },
    { key: 'full_name', transform: 'middle_names', auto: ['additional-name'], words: /middle ?name/ },
    { key: 'email', transform: 'as_is', auto: ['email'], words: /e ?mail/ },
    { key: 'phone', transform: 'as_is', auto: ['tel', 'tel-national'], words: /phone|mobile|\bcell\b|\btel\b|contact number/ },
    { key: 'date_of_birth', transform: 'date', auto: ['bday'], words: /birth|\bdob\b|d\.o\.b/ },
    { key: 'address', transform: 'postcode', auto: ['postal-code'], words: /post ?code|\bzip\b|postal code/ },
    { key: 'address', transform: 'suburb', auto: ['address-level2'], words: /suburb|\bcity\b|\btown\b/ },
    { key: 'address', transform: 'before_first_comma', auto: ['address-line1'], words: /street|address line ?1|address 1/ },
    { key: 'address', transform: 'as_is', auto: ['street-address'], words: /address/ },
    {
      key: 'full_name', transform: 'as_is', auto: ['name'], words: /\bname\b/,
      not: /user|company|business|organi[sz]ation|bank|account|card|file|pet|school|employer|emergency|referee|contact|kin|parent|partner|spouse/,
    },
  ]

  function ruleMatches(el, words, items) {
    const auto = (el.getAttribute('autocomplete') || '').toLowerCase()
    const byKey = Object.fromEntries(items.map((item) => [item.key, item]))

    for (const rule of RULES) {
      const fits = rule.auto.includes(auto) || (rule.words.test(words) && !(rule.not && rule.not.test(words)))
      if (!fits) continue
      const item = byKey[rule.key]
      if (!item) return [] // the rule knows the field, but we do not have that detail
      const transform = rule.transform === 'date' ? dateFormatFor(el, words) : rule.transform
      return [{ ...item, value: change(item.value, transform) }]
    }

    // Your extra details: suggest one when its label appears in the field's words.
    // "Tax file number" fits the field "Tax file number (TFN)".
    const simple = (text) => text.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
    const fieldWords = simple(words)
    return items.filter((item) => item.key.startsWith('fact_') && simple(item.description).length > 2 && fieldWords.includes(simple(item.description)))
  }

  // ---------- 5. Version 2: ask the server (label + names only) ----------
  const asked = new Map() // label -> answer, so we ask about each label once

  function askServer(label, items) {
    if (asked.has(label)) return Promise.resolve(asked.get(label))
    const keys = items.map(({ key, description }) => ({ key, description })) // no values!
    return chrome.runtime.sendMessage({ type: 'match_label', label, keys }).then((answer) => {
      asked.set(label, answer)
      return answer
    }).catch(() => null)
  }

  async function suggestionsFor(el) {
    const items = profileItems()
    if (!items.length) return []
    const label = labelOf(el)
    const words = wordsOf(el, label)

    const found = ruleMatches(el, words, items)
    if (found.length || !useAI || !label) return found

    const answer = await askServer(label, items)
    const item = answer && items.find((i) => i.key === answer.profile_key)
    if (!item) return []
    const transform = el.type === 'date' && answer.transform.startsWith('date_') ? 'date_yyyy-mm-dd' : answer.transform
    return [{ ...item, value: change(item.value, transform) }]
  }

  // ---------- 6. The suggestion box ----------
  // It lives in a "closed shadow root", so the page cannot read or click it.
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;z-index:2147483647;display:none;'
  const shadow = host.attachShadow({ mode: 'closed' })
  shadow.innerHTML = `
    <style>
      .box { font: 13px/1.4 system-ui, -apple-system, sans-serif; color: #0f172a; background: #fff;
             border: 1px solid #e5e7eb; border-radius: 10px; box-shadow: 0 8px 24px rgba(15,23,42,.14);
             min-width: 240px; max-width: 360px; overflow: hidden; }
      .head { padding: 6px 12px; font-size: 11px; color: #64748b; background: #f6f8fb; border-bottom: 1px solid #e5e7eb; }
      .row { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-top: 1px solid #f1f5f9; }
      .row:first-of-type { border-top: none; }
      .text { flex: 1; min-width: 0; }
      .what { font-size: 11px; color: #64748b; }
      .value { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      button { font: inherit; font-size: 12px; border-radius: 6px; padding: 3px 10px; cursor: pointer;
               border: 1px solid #e5e7eb; background: #fff; color: #0f172a; }
      button.fill { background: #2563eb; border-color: #2563eb; color: #fff; }
      button:hover { opacity: .85; }
    </style>
    <div class="box"><div class="head">Form Filler</div><div class="rows"></div></div>`
  const rows = shadow.querySelector('.rows')
  document.documentElement.appendChild(host)

  let current = null // the field the box belongs to

  // Clicking inside the box must not take the focus away from the field.
  shadow.addEventListener('mousedown', (event) => event.preventDefault())

  function place() {
    if (!current || host.style.display === 'none') return
    const rect = current.getBoundingClientRect()
    host.style.top = `${Math.min(rect.bottom + 4, window.innerHeight - 40)}px`
    host.style.left = `${Math.max(rect.left, 4)}px`
  }

  function hide() {
    host.style.display = 'none'
    current = null
  }

  const hidden = (value) => '•••• ' + String(value).slice(-3)

  function show(el, suggestions) {
    current = el
    rows.replaceChildren()
    for (const s of suggestions) {
      const row = document.createElement('div')
      row.className = 'row'
      const text = document.createElement('div')
      text.className = 'text'
      const what = document.createElement('div')
      what.className = 'what'
      what.textContent = s.description // textContent, never innerHTML: page text stays text
      const value = document.createElement('div')
      value.className = 'value'
      value.textContent = s.sensitive ? hidden(s.value) : s.value
      text.append(what, value)
      row.append(text)

      if (!s.sensitive) {
        const fill = document.createElement('button')
        fill.className = 'fill'
        fill.textContent = 'Fill'
        fill.addEventListener('click', (event) => {
          if (!event.isTrusted) return // only a real click by you
          fillField(el, s.value)
          hide()
        })
        row.append(fill)
      }

      const copy = document.createElement('button')
      copy.textContent = 'Copy'
      copy.addEventListener('click', (event) => {
        if (!event.isTrusted) return
        copyText(s.value).then(() => { copy.textContent = 'Copied' })
      })
      row.append(copy)
      rows.append(row)
    }
    host.style.display = 'block'
    place()
  }

  // Set the value the way a person typing would, so React/Vue pages notice.
  function fillField(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }

  let copying = false

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      // http:// pages have no navigator.clipboard: use the old way of copying.
      const field = current
      copying = true
      const area = document.createElement('textarea')
      area.value = text
      area.style.cssText = 'position:fixed;opacity:0;'
      document.body.appendChild(area)
      area.select()
      document.execCommand('copy')
      area.remove()
      if (field) field.focus()
      copying = false
    }
  }

  // ---------- 7. Listen for clicks into fields ----------
  document.addEventListener('focusin', async (event) => {
    const el = event.target
    if (copying) return // our own hidden copy box, not a real field
    if (!helpsWith(el) || !profile) return hide()
    const suggestions = await suggestionsFor(el)
    if (document.activeElement !== el) return // you already moved on
    if (suggestions.length) show(el, suggestions)
    else hide()
  })

  document.addEventListener('focusout', (event) => {
    if (copying) return
    if (event.target === current) setTimeout(() => { if (document.activeElement !== current) hide() }, 150)
  })
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') hide() })
  window.addEventListener('scroll', place, true)
  window.addEventListener('resize', place)

  // ---------- 8. Receive the profile from the Form Filler app ----------
  // Only the app on localhost:5173 can hand over a profile. Other websites cannot,
  // because they can not pretend to be that address.
  const isApp = ['localhost', '127.0.0.1'].includes(location.hostname) && location.port === '5173'
  if (isApp) {
    window.addEventListener('message', (event) => {
      if (event.source !== window || event.data?.type !== 'form-filler-save-profile') return
      const p = event.data.profile
      if (!p || typeof p !== 'object' || !Array.isArray(p.other_facts)) return
      chrome.storage.local.set({ profile: p }).then(() => {
        window.postMessage({ type: 'form-filler-profile-saved' }, location.origin)
      })
    })
  }
})()
