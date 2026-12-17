# Calm YouTube

A calm, book-like YouTube page for the TV: only the channels you add, no Shorts, no search, no suggestions, no comments.
Live at the Vercel address for this project; the library (channels, categories, settings) is saved online, so a laptop, a phone and a TV all share it.

## Using it
- Open the site on the laptop plugged into the TV and press **F11** for full screen.
- Tap the lock (top right) to open the **parent area**. (A PIN can be switched on later; see "PIN" below.)
- Pick a video, read about it, press **Play**. A title card reads the title, channel and description aloud first; when the show ends (and Breaks are on) the big heading says, and the TV reads aloud in the same voice, “Well watched. Now everyone go take a break. The TV commands you to!” With Breaks off it just says “Well watched.”
- The **Aa** button (top right) changes the look: Paper, Sage, Sky, Evening, Midnight, or Automatic.
- The **search box** at the top looks through the channels and videos in your library (never all of YouTube). Press `/` to jump to it. On phones it is a magnifier that unfolds into the box. It can be switched off in Settings.
- On a video's page, the picture itself is a Play button too. On phones the title comes first, then the picture and Play.
- **Mistakes can be undone:** removing a channel or deleting a category happens at once, with an **Undo** note for a few seconds. Other questions (hide a video, clear the diary, more time on the resting screen) use the app's own panel, which works with a TV remote.
- **Skipping a break** needs the PIN, or, while the PIN is switched off, holding the button for 3 seconds.
- **During quiet hours or after the daily limit**, the resting screen has a **Parent** button. It needs the PIN, or, while the PIN is switched off, holding it for 3 seconds. Parent settings open on top; **Done** brings the resting screen back.
- **Switches** (Settings and elsewhere) are green and slid right when ON, grey and slid left when OFF, with the word beside them.

## Layout: pages, not scrolling
- Every page is two panes (left : right = 1 : 2, so a third and two thirds). **Today:** greeting, date and shows-today on the left, the shelf on the right. **Library:** categories as tabs on the left, channels as cards (two per row) on the right. **Channel:** the category's channels on the left (this one highlighted), its videos on the right. **Video:** picture and Play on the left, title and description on the right.
- The right pane is a notepad sheet. A list that doesn't fit is cut into pages; **Turn the page ›** (or `PageDown`) fades the page out and the next one in, **‹ Back** (or `PageUp`) goes back. Going Back from a video returns to the same page.
- Phones and very short screens fall back to one scrolling column. The parent area is a settings panel and still scrolls.
- `js/pager.js` does the measuring and the page folding; `js/explain.js` trims video descriptions down to the part that explains the video (sponsors, subscribe asks, links, credits and curriculum notes are removed).

## The parent area
| Tab | What it does |
|---|---|
| **Library** | Add a channel (type its name for suggestions, or paste a link or `@handle`) or a bookmarked video. Choose each channel's category, whether it is *Automatic* or *Review first*, and whether it is a *Story* channel (adds “Just listen”). |
| **Curate** | Approve or hide videos from *Review first* channels; see what is pinned to Today and what is marked *Watch together*; unhide videos. |
| **Activity** | *This week* (shows, minutes, topics and two conversation starters), then a diary of what was watched on this device (kept on the device, never sent anywhere). |
| **Settings** | Everything below. Every item is a switch you can turn on or off, with its numbers adjustable. |

### Habits (synced to every device)
A new library starts with **Calm setup** on: 3 shows a day, a 2-minute break after each, quiet hours 7:30 p.m.–7:00 a.m., the evening wind-down and no videos over 30 minutes or livestreams. A library whose settings were already saved keeps them; the **Calm setup** button turns it all on in one tap.
- **Words only in the evening** — during the wind-down, lists show no pictures.
- **Follow-along reading** — on the title card, each word of the description lights up as the narrator reads it.
- **Just listen** — on Story channels: sound only, the picture stays a soft still.
- **A question at the end** and **Ideas for the break** — starter sets for each kind of category (stories, science, music, art, words, general), editable per category.
- **“Find a book about this”** — after a show, a link that searches the North Vancouver District Public Library for the topic (only the topic words are sent).
- **“Minutes left” reminders** — up to two (for example at 3 minutes and at 1 minute left): the screen goes black, a voice says “Hi, just a friendly reminder, this video has 3 minutes left.”, then the show carries on. Not used for very short videos.
- **Last-show goodbye** — “This is your last show today” before it starts; afterwards the library closes like a book.
- **Theme days** — a different category leads on Today each day (automatic, or chosen per weekday). Today also shows a shrinking circle for the time left.
- **Watch together** — mark a video on its page (parent mode); it then says “Watch this one with a grown-up”.

### Settings (synced to every device)
- **Shows per day** — a show counts after a minute of watching; shown as dots on Today.
- **Quiet hours** — the library "rests" at set times (ranges may run past midnight).
- **Break between shows** — a calm pause after each show: 3 to 5 small animated scenes of kids at play (picked at random from 20: walking, climbing trees, swings, sandcastles, kites…) and a progress bar that fills as the break runs out.
- **Evening wind-down** — softer colours and a volume cap shortly before quiet hours begin.
- **Filter long videos and livestreams** — by title words and/or a longest length (length is known after a first play).
- **Review-first channels**, **Hide-this-video button**, **Picks on Today**, **Search box**, **Suggest the next episode** (a button only; never autoplays).
- **Daily time limit** — minutes per day.

### Settings (this device only)
Voice narration (on/off, voice, pace), activity diary, refresh-on-return, **TV mode**, **light effects**, hide the parent lock on a TV.

## How it works
- `index.html`, `styles.css`, `js/` — the site (plain modules, no build step).
  `js/rules.js` holds the pure rules (quiet hours, filters); `js/scenes.js` the 20 break animations (SVG + CSS); `js/views.js` the screens; `js/player.js` the locked-down player and title card;
  `js/parent.js`, `js/curate.js`, `js/settings-ui.js` the parent area; `js/tv.js` Google TV / remote support.
- `api/` — small server functions: `feed` (channel and playlist videos, regular videos only so no Shorts), `playlists`, `resolve`
  (turns a link into a channel or video), `refresh` (keeps channel names/pictures/descriptions fresh), `config` (saves the library; checks the PIN).
- No YouTube account or API key is used. The video player is YouTube's own embed, covered so nothing in it can be clicked.

## Run locally
```bash
npm install
npm run dev        # http://localhost:3000, settings saved in .data/
```

## Deploy (Vercel, free Hobby plan)
Import the repo in Vercel and connect a **private Blob** store to it (this sets `BLOB_READ_WRITE_TOKEN`). The site deploys from `main`.

## PIN
The parent PIN is switched off while testing. Set the environment variable `REQUIRE_PIN=1` on the server to turn it back on.
An on-screen number pad appears in the PIN box on touch screens and in TV mode.

## Google TV
**TV mode** (Settings → This device, or `?tv=1` in the address) gives a bigger focus highlight, remote Play/Pause/Rewind/Fast-forward keys and a Back button
handler (`window.tvBack()`), hides the parent lock, and turns on light effects. A small Android wrapper app is the planned way to run it on a Google TV projector.

## Tests
See `tests/README.md` (`bash tests/run-all.sh`).

## Limits
- Each channel shows about its 15 newest videos (plus its 15 most-watched); long playlists show their first 15.
- Video lengths appear only after a video has been played once on a device.
- The PIN keeps kids out of settings; it is not a security system. Don't share the web address widely.
- Voice narration uses the device's built-in voices, so quality varies by browser and computer.
