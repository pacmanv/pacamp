# PacAmp

A classic desktop music player, rebuilt for the browser: two switchable skins, Spotify
streaming, and music visualizers. Built with React, TypeScript, Tailwind CSS and Vite.

## Run it

You need Node.js 20.19+ or 22.12+.

```powershell
npm install
```

```powershell
npm run dev
```

Open <http://127.0.0.1:5173>. Three built-in demo tunes work right away, so you can try the
player, skins and visualizers before setting up Spotify.

## Floating window (Windows)

PacAmp can also run like the original: a small window with no border or title bar. Set it up once:

```powershell
npm run desktop:setup
```

Then double-click **PacAmp** in the project folder. It does not need the development server.

- **Move it** by dragging any of PacAmp's own title bars.
- **Right-click** for size, skin, always on top, reload and exit. The button at the top left opens the
  same menu.
- **Log in to Spotify here too.** It keeps its own login, separate from your browser. The login uses
  the same redirect URI.
- After changing the code or `.env`, run `npm run desktop:setup` again to rebuild it.

The setup downloads Microsoft's WebView2 control from nuget.org and checks its signature. Windows
PowerShell hosts the window, so there is no unsigned `.exe` for Smart App Control to block. Settings
and the login are stored in `%LOCALAPPDATA%\PacAmp`.

## Connect Spotify

Streaming needs **Spotify Premium**.

1. Open the [Spotify developer dashboard](https://developer.spotify.com/dashboard) and create an
   app. Any name will do.
2. Add this Redirect URI, exactly as written. Spotify does not accept `localhost`.

   ```text
   http://127.0.0.1:5173/callback
   ```

3. Under the APIs you plan to use, select **Web API** and **Web Playback SDK**, then save.
4. Copy the app's **Client ID**.
5. Create your `.env` file:

   ```powershell
   Copy-Item .env.example .env
   ```

6. Open `.env` and paste the Client ID after the equals sign:

   ```ini
   VITE_SPOTIFY_CLIENT_ID=your_client_id_here
   ```

7. Stop and restart `npm run dev`, so it picks up the new file.
8. Choose **LOG IN** in the playlist window.

Do not put a Client *Secret* in `.env`. Everything starting with `VITE_` ends up in the browser,
and the PKCE login used here does not need one.

New Spotify apps start in a limited tier: the app's owner needs Premium, and only the owner plus up
to five people added under *User Management* can log in.

### If something goes wrong

| Message or symptom | What to do |
| --- | --- |
| `INVALID_CLIENT: Invalid redirect URI` | The URI in the dashboard must match step 2 exactly. |
| "Set VITE_SPOTIFY_CLIENT_ID in .env…" | Check step 6, then restart the dev server. |
| "…needs a Spotify Premium account" | Free accounts cannot stream in a web page. |
| "Spotify does not share this playlist with apps" | Normal for playlists Spotify makes itself. Your own playlists and liked songs work. |
| "Spotify cannot find this player" | Reload the page, wait a few seconds, then pick a song again. |

## Using the player

| Control | What it does |
| --- | --- |
| **Skin switch** (above the player) | Swaps the green and amber skins. Your choice is remembered. |
| **Small analyzer** (under the clock) | Click to cycle bars, oscilloscope and off. |
| **EQ / PL / lightning bolt** | Show or hide the equalizer, playlist and visualizer windows. |
| **LISTS / LIKED / DEMO** | Your playlists, your liked songs, the built-in tunes. |

### Visualizers and Spotify

Spotify's player gives web pages no access to its audio. So while Spotify plays, the visuals follow
a silent stand-in beat by default. To make them follow the real music, choose **Live audio** in
the visualizer window, pick this tab, and turn on tab audio. Your browser must support sharing tab
audio, as Chrome and Edge do. The audio is only analyzed on your computer.

Demo tunes always drive the visuals directly.

> **Before you publish this app:** Spotify's
> [developer policy](https://developer.spotify.com/policy) restricts synchronizing its recordings
> with visual media and analyzing its content. It does not say whether a music visualizer counts.
> Check with Spotify first.

## What V1 leaves out

- The 10-band equalizer is artwork only, and so is the balance slider.
- There is no `.wsz` skin import, local file playback, crossfading or playlist editing.
- Spotify does not report a track's bitrate, so "256 kbps / 44 kHz" is a typical value, not a
  measurement.

## How the code is organized

```text
src/
  App.tsx        Puts the windows together
  components/    Player, playlist and equalizer windows, and small controls
  skins/         One CSS file per skin, plus canvas colors
  player/        Playback: one interface, with the demo version and React hooks
  spotify/       Login (PKCE), Web API, Web Playback SDK
  audio/         Web Audio graph, demo tunes, tab audio capture
  visualizer/    Visualizer window and its two engines
  desktop/       The page's half of the floating window
  test/          Automated tests
desktop/         The floating window itself (PowerShell) and its setup
```

- **Add a skin:** copy `skins/amber.css`, change its `[data-skin]` name, import it in `index.css`,
  and register it in `skins/skins.ts`. The header has a two-way switch, so a third skin also needs a
  different control in `components/TopStrip.tsx`.
- **Add an AVS preset:** add a name and a `draw` function to `visualizer/avsPresets.ts`.
- **Add a visualizer mode:** implement `VisualizerEngine` and register it in
  `visualizer/engine.ts`. Its button then appears in the window.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Type-check and build into `dist/` |
| `npm run preview` | Serve the build locally |
| `npm run desktop:setup` | Build, then prepare the floating window and its shortcut |
| `npm run desktop` | Build and open the floating window |
| `npm test` | Run the tests |
| `npm run coverage` | Run the tests with a coverage report |

The Spotify tests use a fake Spotify, so they never contact the real service.

## Hosting it

- Serve it over HTTPS, send unknown paths such as `/callback` to `index.html`, and add your own
  `https://…/callback` address to the Spotify dashboard.
- Login tokens are kept in `localStorage`, because there is no server to hold them. Any script that
  runs on the page could read them, so set a Content Security Policy. This is an untested starting
  point. Butterchurn compiles its presets at run time, which is why it needs `'unsafe-eval'`:

  ```text
  default-src 'self';
  script-src 'self' 'unsafe-eval' https://sdk.scdn.co;
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: https://*.scdn.co https://*.spotifycdn.com;
  connect-src 'self' https://*.spotify.com wss://*.spotify.com;
  media-src 'self' blob: https://*.scdn.co https://*.spotifycdn.com;
  frame-src https://sdk.scdn.co;
  object-src 'none';
  base-uri 'self';
  form-action 'self';
  ```

## Why Rollup is overridden

`package.json` swaps Rollup, Vite's bundler, for its official WebAssembly build
(`@rollup/wasm-node`). Some Windows security policies block Rollup's native module, and this version
avoids it. If your computer has no such policy, you can delete the `overrides` block and reinstall.
