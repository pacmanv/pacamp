import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createChallenge, randomToken } from '../spotify/pkce'
import {
  completeLogin,
  getAccessToken,
  isLoggedIn,
  LoginExpiredError,
  logout,
  startLogin,
  subscribeToAuth,
} from '../spotify/spotifyAuth'
import { CLIENT_ID, json, storeTokens, TOKEN_KEY } from './fakes'

const PENDING_KEY = 'pacamp.spotify.pendingLogin'
const fetchMock = vi.fn<typeof fetch>()

const sentForm = (call = 0) => new URLSearchParams(String(fetchMock.mock.calls[call]?.[1]?.body))
const returnFromSpotify = (query: string) => window.history.replaceState(null, '', `/callback?${query}`)

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('VITE_SPOTIFY_CLIENT_ID', CLIENT_ID)
  vi.stubEnv('VITE_SPOTIFY_REDIRECT_URI', '')
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  window.history.replaceState(null, '', '/')
})

test('matches the PKCE example in RFC 7636', async () => {
  const challenge = await createChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')
  expect(challenge).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
})

test('random tokens are unique and of a length PKCE allows', () => {
  expect(randomToken()).toMatch(/^[\w-]{43,128}$/)
  expect(randomToken()).not.toBe(randomToken())
})

test('sends the user to Spotify with a PKCE challenge and no secret', async () => {
  const navigate = vi.fn()
  await startLogin(navigate)

  const url = new URL(String(navigate.mock.calls[0]?.[0]))
  const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? '{}')
  expect(url.origin + url.pathname).toBe('https://accounts.spotify.com/authorize')
  expect(Object.fromEntries(url.searchParams)).toMatchObject({
    client_id: CLIENT_ID,
    response_type: 'code',
    redirect_uri: 'http://127.0.0.1:5173/callback',
    code_challenge_method: 'S256',
    code_challenge: await createChallenge(pending.verifier),
    state: pending.state,
  })
  expect(url.searchParams.get('scope')).toContain('streaming')
  expect(url.href).not.toContain(pending.verifier)
})

test('explains a missing Client ID', async () => {
  vi.stubEnv('VITE_SPOTIFY_CLIENT_ID', '')
  await expect(startLogin(vi.fn())).rejects.toThrow('VITE_SPOTIFY_CLIENT_ID')
})

test('swaps the returned code for tokens and cleans the address bar', async () => {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ verifier: 'v', state: 's' }))
  returnFromSpotify('code=abc&state=s')
  fetchMock.mockResolvedValue(json({ access_token: 'A', refresh_token: 'R', expires_in: 3600 }))
  const onChange = vi.fn()
  const unsubscribe = subscribeToAuth(onChange)

  await completeLogin()
  unsubscribe()

  expect(Object.fromEntries(sentForm())).toEqual({
    grant_type: 'authorization_code',
    client_id: CLIENT_ID,
    code: 'abc',
    redirect_uri: 'http://127.0.0.1:5173/callback',
    code_verifier: 'v',
  })
  expect(isLoggedIn()).toBe(true)
  expect(onChange).toHaveBeenCalledOnce()
  expect(window.location.href).toBe('http://127.0.0.1:5173/')
  expect(sessionStorage.getItem(PENDING_KEY)).toBeNull()
})

test.each([
  ['a forged state', 'code=abc&state=evil', 'could not be verified'],
  ['a cancelled login', 'error=access_denied&state=s', 'cancelled'],
  ['another login error', 'error=server_error&state=s', 'login failed'],
])('rejects %s without contacting Spotify', async (_name, query, message) => {
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ verifier: 'v', state: 's' }))
  returnFromSpotify(query)
  await expect(completeLogin()).rejects.toThrow(message)
  expect(fetchMock).not.toHaveBeenCalled()
  expect(isLoggedIn()).toBe(false)
})

test('does nothing on an ordinary page load', async () => {
  await completeLogin()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('reuses a fresh token and refreshes one that is about to expire', async () => {
  storeTokens()
  await expect(getAccessToken()).resolves.toBe('stored-access')
  expect(fetchMock).not.toHaveBeenCalled()

  storeTokens(30_000)
  fetchMock.mockResolvedValue(json({ access_token: 'new', expires_in: 3600 }))
  await expect(getAccessToken()).resolves.toBe('new')
  expect(sentForm().get('grant_type')).toBe('refresh_token')
  // Spotify left out refresh_token, so the old one has to survive.
  expect(JSON.parse(localStorage.getItem(TOKEN_KEY) ?? '{}')).toMatchObject({
    accessToken: 'new',
    refreshToken: 'stored-refresh',
  })
})

test('parallel callers share a single refresh', async () => {
  storeTokens(0)
  fetchMock.mockResolvedValue(json({ access_token: 'new', expires_in: 3600 }))
  await expect(Promise.all([getAccessToken(), getAccessToken()])).resolves.toEqual(['new', 'new'])
  expect(fetchMock).toHaveBeenCalledOnce()
})

test('a rejected refresh token logs the user out; an outage does not', async () => {
  storeTokens(0)
  fetchMock.mockResolvedValueOnce(json({}, 503))
  await expect(getAccessToken()).rejects.toThrow('HTTP 503')
  expect(isLoggedIn()).toBe(true)

  fetchMock.mockResolvedValueOnce(json({ error: 'invalid_grant' }, 400))
  await expect(getAccessToken()).rejects.toBeInstanceOf(LoginExpiredError)
  expect(isLoggedIn()).toBe(false)
})

test('logging out during a refresh does not log the user back in', async () => {
  storeTokens(0)
  let respond: (response: Response) => void = () => {}
  fetchMock.mockReturnValue(new Promise((resolve) => (respond = resolve)))
  const pending = getAccessToken()
  logout()
  respond(json({ access_token: 'late', expires_in: 3600 }))
  await pending
  expect(isLoggedIn()).toBe(false)
})

test('treats damaged storage as logged out', async () => {
  localStorage.setItem(TOKEN_KEY, '{"accessToken":')
  expect(isLoggedIn()).toBe(false)
  localStorage.setItem(TOKEN_KEY, '{"accessToken":1}')
  await expect(getAccessToken()).rejects.toBeInstanceOf(LoginExpiredError)
})

test('rejects a malformed token response', async () => {
  storeTokens(0)
  fetchMock.mockResolvedValue(json({ access_token: 5 }))
  await expect(getAccessToken()).rejects.toThrow('unexpected login response')
})

test('keeps the session when another tab has already renewed it', async () => {
  storeTokens(0)
  fetchMock.mockImplementation(async () => {
    const renewed = { accessToken: 'theirs', refreshToken: 'rotated', expiresAt: Date.now() + 3_600_000 }
    localStorage.setItem(TOKEN_KEY, JSON.stringify(renewed))
    return json({ error: 'invalid_grant' }, 400)
  })
  await expect(getAccessToken()).resolves.toBe('theirs')
  expect(isLoggedIn()).toBe(true)
})

test('notices a login or logout in another tab', () => {
  const onChange = vi.fn()
  const unsubscribe = subscribeToAuth(onChange)
  window.dispatchEvent(new StorageEvent('storage', { key: 'something.else' }))
  expect(onChange).not.toHaveBeenCalled()
  window.dispatchEvent(new StorageEvent('storage', { key: TOKEN_KEY }))
  expect(onChange).toHaveBeenCalledOnce()
  unsubscribe()
  window.dispatchEvent(new StorageEvent('storage', { key: TOKEN_KEY }))
  expect(onChange).toHaveBeenCalledOnce()
})
