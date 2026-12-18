import { SDK_URL } from './spotifyConfig'

let sdk: Promise<typeof Spotify> | null = null

/** Loads Spotify's player script once, and only after the user has logged in. */
export function loadSpotifySdk(): Promise<typeof Spotify> {
  sdk ??= new Promise((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => resolve(window.Spotify)

    const script = document.createElement('script')
    script.src = SDK_URL
    script.async = true
    script.onerror = () => {
      // Forget the failure so the next login attempt can try again.
      sdk = null
      script.remove()
      reject(new Error('Could not load the Spotify player. Check your connection or ad blocker.'))
    }
    document.head.append(script)
  })
  return sdk
}
