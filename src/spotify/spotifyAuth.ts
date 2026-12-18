/**
 * Spotify login using Authorization Code with PKCE.
 *
 *   startLogin()      -> Spotify's consent page
 *   completeLogin()   <- back on /callback?code=…, swaps the code for tokens
 *   getAccessToken()  -> a valid token, refreshed when it is about to expire
 */
import { createChallenge, randomToken } from './pkce'
import { ACCOUNTS_URL, getSpotifyConfig, SCOPES, type SpotifyConfig } from './spotifyConfig'

interface TokenSet {
  readonly accessToken: string
  readonly refreshToken: string
  readonly expiresAt: number
}

interface PendingLogin {
  readonly verifier: string
  readonly state: string
}

const TOKEN_KEY = 'pacamp.spotify.tokens'
const PENDING_KEY = 'pacamp.spotify.pendingLogin'
const EXPIRY_MARGIN_MS = 60_000

/** The session is over and the user has to log in again. */
export class LoginExpiredError extends Error {
  override name = 'LoginExpiredError'
}

const listeners = new Set<() => void>()
let refreshInFlight: Promise<string> | null = null

// ---------------------------------------------------------------- token store

function parse<T>(raw: string | null, isValid: (value: Partial<T>) => boolean): T | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<T> | null
    return value && isValid(value) ? (value as T) : null
  } catch {
    // Hand-edited or truncated storage is the same as not being logged in.
    return null
  }
}

function readTokens(): TokenSet | null {
  return parse<TokenSet>(
    localStorage.getItem(TOKEN_KEY),
    (value) =>
      typeof value.accessToken === 'string' &&
      typeof value.refreshToken === 'string' &&
      typeof value.expiresAt === 'number',
  )
}

function saveTokens(tokens: TokenSet | null): void {
  if (tokens) localStorage.setItem(TOKEN_KEY, JSON.stringify(tokens))
  else localStorage.removeItem(TOKEN_KEY)
  listeners.forEach((listener) => listener())
}

export const isLoggedIn = (): boolean => readTokens() !== null

export const logout = (): void => saveTokens(null)

export function subscribeToAuth(listener: () => void): () => void {
  listeners.add(listener)
  // Browsers send this event for changes made in other tabs only.
  const onStorage = (event: StorageEvent): void => {
    if (event.key === TOKEN_KEY || event.key === null) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

// ------------------------------------------------------------- token endpoint

function requireConfig(): SpotifyConfig {
  const config = getSpotifyConfig()
  if (!config) throw new Error('Set VITE_SPOTIFY_CLIENT_ID in .env, then restart the dev server.')
  return config
}

async function requestTokens(
  params: Record<string, string>,
  previousRefreshToken = '',
): Promise<TokenSet> {
  const response = await fetch(`${ACCOUNTS_URL}/api/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
  })
  // 400 means the code or refresh token was rejected, so retrying cannot help.
  if (response.status === 400) {
    throw new LoginExpiredError('Spotify login expired. Please log in again.')
  }
  if (!response.ok) throw new Error(`Spotify login failed (HTTP ${response.status}).`)

  const body = (await response.json()) as {
    access_token?: unknown
    refresh_token?: unknown
    expires_in?: unknown
  }
  if (typeof body.access_token !== 'string' || typeof body.expires_in !== 'number') {
    throw new Error('Spotify sent an unexpected login response.')
  }
  return {
    accessToken: body.access_token,
    // Spotify only includes a refresh token when it has been rotated.
    refreshToken:
      typeof body.refresh_token === 'string' ? body.refresh_token : previousRefreshToken,
    expiresAt: Date.now() + body.expires_in * 1000,
  }
}

// ----------------------------------------------------------------- login flow

export async function startLogin(
  navigate: (url: string) => void = (url) => window.location.assign(url),
): Promise<void> {
  const { clientId, redirectUri } = requireConfig()
  const pending: PendingLogin = { verifier: randomToken(), state: randomToken() }
  sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending))

  const query = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    scope: SCOPES.join(' '),
    state: pending.state,
    code_challenge_method: 'S256',
    code_challenge: await createChallenge(pending.verifier),
  })
  navigate(`${ACCOUNTS_URL}/authorize?${query}`)
}

/**
 * Call once on page load. Does nothing unless Spotify has just redirected back
 * here. Throws with a readable message when the login did not work.
 */
export async function completeLogin(): Promise<void> {
  const query = new URLSearchParams(window.location.search)
  const code = query.get('code')
  const error = query.get('error')
  if (!code && !error) return

  const pending = parse<PendingLogin>(
    sessionStorage.getItem(PENDING_KEY),
    (value) => typeof value.verifier === 'string' && typeof value.state === 'string',
  )
  sessionStorage.removeItem(PENDING_KEY)
  // Drop the one-time code from the address bar and history.
  window.history.replaceState(null, '', '/')

  // A mismatched state means this redirect was not started by this tab.
  if (!pending || query.get('state') !== pending.state) {
    throw new Error('Spotify login could not be verified. Please try again.')
  }
  if (!code) {
    throw new Error(
      error === 'access_denied' ? 'Spotify login was cancelled.' : 'Spotify login failed.',
    )
  }

  const { clientId, redirectUri } = requireConfig()
  saveTokens(
    await requestTokens({
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      redirect_uri: redirectUri,
      code_verifier: pending.verifier,
    }),
  )
}

// ---------------------------------------------------------------- token usage

async function refresh(refreshToken: string): Promise<string> {
  try {
    const tokens = await requestTokens(
      {
        grant_type: 'refresh_token',
        client_id: requireConfig().clientId,
        refresh_token: refreshToken,
      },
      refreshToken,
    )
    // The user may have logged out while the request was running.
    if (isLoggedIn()) saveTokens(tokens)
    return tokens.accessToken
  } catch (error) {
    if (!(error instanceof LoginExpiredError)) throw error
    // Another tab may have used this refresh token first and stored a new one.
    const current = readTokens()
    if (current && current.refreshToken !== refreshToken) return current.accessToken
    logout()
    throw error
  }
}

export async function getAccessToken(options: { forceRefresh?: boolean } = {}): Promise<string> {
  const tokens = readTokens()
  if (!tokens) throw new LoginExpiredError('Log in to Spotify first.')

  const isFresh = tokens.expiresAt - EXPIRY_MARGIN_MS > Date.now()
  if (isFresh && !options.forceRefresh) return tokens.accessToken

  // Refresh tokens can be single-use, so concurrent callers share one request.
  refreshInFlight ??= refresh(tokens.refreshToken).finally(() => {
    refreshInFlight = null
  })
  return refreshInFlight
}
