import BackButton from '../components/BackButton.jsx'
import Markdown from '../components/Markdown.jsx'
import { useTitle } from '../lib/useTitle.js'
import terms from '../content/terms.md?raw'
import Credit from '../components/Credit.jsx'
import privacy from '../content/privacy.md?raw'

const PAGES = {
  terms: { title: 'Terms of use', source: terms },
  privacy: { title: 'Privacy notice', source: privacy },
}

export default function Legal({ page }) {
  const { title, source } = PAGES[page]
  useTitle(title)
  return (
    <div className="page page-narrow">
      <BackButton />
      <h1 className="page-title">{title}</h1>
      <div className="card">
        <Markdown source={source} skipTitle />
      </div>
      <Credit />
    </div>
  )
}
