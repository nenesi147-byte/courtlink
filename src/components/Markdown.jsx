import { Link } from 'react-router-dom'
import { CONTACT_EMAIL, OPERATOR_NAME, OPERATOR_PEOPLE, SITE_HOST } from '../lib/site.js'

// A small reader for the plain text pages (terms, privacy): headings, paragraphs, lists,
// **bold**, [links](/path), {{email}}, {{operator}}, {{people}} and {{site}}. Nothing in these files comes from users.

function inline(text, keyBase) {
  const parts = []
  const pattern = /\*\*(.+?)\*\*|\[(.+?)\]\((.+?)\)|\{\{(email|operator|people|site)\}\}/g
  let last = 0
  let m
  let i = 0
  while ((m = pattern.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    const key = `${keyBase}-${i++}`
    if (m[1]) parts.push(<strong key={key}>{m[1]}</strong>)
    else if (m[2]) {
      parts.push(
        m[3].startsWith('/') ? (
          <Link key={key} to={m[3]}>
            {m[2]}
          </Link>
        ) : (
          <a key={key} href={m[3]} target="_blank" rel="noreferrer">
            {m[2]}
          </a>
        ),
      )
    } else if (m[4] === 'operator') {
      parts.push(OPERATOR_NAME)
    } else if (m[4] === 'people') {
      parts.push(OPERATOR_PEOPLE)
    } else if (m[4] === 'site') {
      parts.push(SITE_HOST)
    } else {
      parts.push(
        <a key={key} href={`mailto:${CONTACT_EMAIL}`}>
          {CONTACT_EMAIL}
        </a>,
      )
    }
    last = pattern.lastIndex
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

export function parseMarkdown(source) {
  const blocks = []
  let list = null
  for (const raw of source.split('\n')) {
    const line = raw.trimEnd()
    if (line.startsWith('- ')) {
      if (!list) blocks.push((list = { type: 'list', items: [] }))
      list.items.push(line.slice(2))
      continue
    }
    list = null
    if (!line.trim()) continue
    const heading = line.match(/^(#{1,3}) (.*)$/)
    if (heading) blocks.push({ type: `h${heading[1].length}`, text: heading[2] })
    else blocks.push({ type: 'p', text: line })
  }
  return blocks
}

export default function Markdown({ source, skipTitle = false }) {
  const blocks = parseMarkdown(source).filter((b, i) => !(skipTitle && i === 0 && b.type === 'h1'))
  return (
    <div className="prose">
      {blocks.map((b, i) => {
        const key = `b${i}`
        if (b.type === 'list')
          return (
            <ul key={key}>
              {b.items.map((item, j) => (
                <li key={j}>{inline(item, `${key}-${j}`)}</li>
              ))}
            </ul>
          )
        if (b.type === 'h1') return <h1 key={key}>{inline(b.text, key)}</h1>
        if (b.type === 'h2') return <h2 key={key}>{inline(b.text, key)}</h2>
        if (b.type === 'h3') return <h3 key={key}>{inline(b.text, key)}</h3>
        return <p key={key}>{inline(b.text, key)}</p>
      })}
    </div>
  )
}
