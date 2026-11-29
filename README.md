# Kids Videos

A calm YouTube page for the TV: only channels you add, no Shorts, no search, no suggestions, no comments.

## Using it
- Open the site on the laptop plugged into the TV, press **F11** for full screen.
- Tap the 🔒 (top right). First time, it asks you to **create a parent PIN**.
- **Add a channel:** paste a channel link or `@handle`, pick a category, tap *Add channel*.
- **Favourites:** paste a video link (or tap ★ on a video while parent mode is on). Each channel only shows its ~15 newest videos, so favourites keep older ones around.
- **Daily time limit:** set minutes per day in the parent area. Counted per device. At the limit the screen says "All done for today"; a parent can enter the PIN to grant 15 more minutes.
- Watched videos get a ✓ (and can be hidden with *Hide watched*); partly watched ones resume where they left off. This is remembered per device.

Keyboard in the player: Space = play/pause, ← → = 10 seconds, ↑ ↓ = volume, F = full screen, Esc/Backspace = back.

## How it works
- `index.html`, `styles.css`, `js/` (modules: screens, player, parent area, shared state) — the page.
- `api/feed.js` — reads each channel's public "Videos" feed (regular videos only, so Shorts never appear).
- `api/resolve.js` — turns a pasted link/handle into a channel or video.
- `api/config.js` + `api/_store.js` — saves the channel list (private Vercel Blob file) and checks the PIN.

## Run locally
```bash
npm install
npm run dev        # http://localhost:3000, settings saved in .data/
```

## Deploy (Vercel, free Hobby plan)
Import the repo in Vercel, add a **Blob** store under Storage (set to *Private*), and connect it to the project. That sets `BLOB_READ_WRITE_TOKEN` automatically.

## Limits
- YouTube's player briefly shows its own title at the start; it can't be clicked.
- The PIN keeps kids out of settings; it is not a security system. Don't share the web address widely.

## Live site
Deployed from the `main` branch on Vercel.
