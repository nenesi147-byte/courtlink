import { Component } from 'react'
import { handleStaleVersion } from '../lib/errorLog.js'

// Catches a crash so people see a short note instead of a blank screen. The error itself is
// recorded by the error log (see main.jsx). A new resetKey (the page address) clears the note.
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error) {
    handleStaleVersion(error)
  }

  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="page crash-note" role="alert">
        <h1 className="page-title">Something went wrong</h1>
        <p>This page stopped working. CourtLink has recorded what happened so it can be fixed.</p>
        <div className="chip-row">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Reload the page
          </button>
          <a className="btn btn-secondary" href="/">
            Go to Explore
          </a>
        </div>
      </div>
    )
  }
}
