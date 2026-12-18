import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './index.css'
import { completeLogin } from './spotify/spotifyAuth'

async function start(): Promise<void> {
  // Spotify only redirects back to the loopback IP. Storage is per origin, so a
  // login begun on "localhost" would come back without its PKCE verifier.
  if (window.location.hostname === 'localhost') {
    const url = new URL(window.location.href)
    url.hostname = '127.0.0.1'
    window.location.replace(url)
    return
  }

  // Outside React, because the one-time code must be redeemed exactly once.
  const notice = await completeLogin().then(
    () => null,
    (error: Error) => error.message,
  )

  const root = document.getElementById('root')
  if (!root) throw new Error('index.html is missing the #root element.')
  createRoot(root).render(
    <StrictMode>
      <App initialNotice={notice} />
    </StrictMode>,
  )
}

void start()
