import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { logError, startErrorLog } from './lib/errorLog.js'
import { startBackgroundHelper } from './lib/install.js'
import { startErrorReveal } from './lib/revealErrors.js'
import './styles.css'

startErrorLog()
startBackgroundHelper()

// Crashes inside the page are recorded too, including ones a safety net already caught (like the map's).
const report = (error, info) => {
  console.error(error)
  logError(error, info?.componentStack)
}

startErrorReveal()

// The app's code loaded, so the one time reload in index.html may be used again if a file ever fails.
try {
  sessionStorage.removeItem('courtlink-reload')
} catch {
  // Storage is switched off in this browser. Nothing to clear.
}

ReactDOM.createRoot(document.getElementById('root'), { onCaughtError: report, onUncaughtError: report }).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
)
