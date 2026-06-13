# Poker Princes

A simple mobile app to manage poker games among a close group of friends.
Built with **React Native + Expo** so the same code runs on both iOS and Android.

## Project location

```
C:\Users\RAMI\AI_PROJECT\poker-princes\
```

## Key files

| File | Purpose |
|---|---|
| `App.js` | Main screen — date + time picker, Confirm button |
| `package.json` | Dependencies |
| `app.json` | Expo configuration |

## How to run

1. Install **Expo Go** on your phone (App Store / Play Store).
2. Open PowerShell on the PC and run:
   ```powershell
   cd C:\Users\RAMI\AI_PROJECT\poker-princes
   npx expo start
   ```
3. Make sure your phone and PC are on the **same Wi-Fi**.
4. Scan the QR code:
   - **iPhone** — Camera app → tap the notification
   - **Android** — open Expo Go → "Scan QR code"

The app loads in ~10 seconds. Edit `App.js` on the PC and the phone reloads automatically.

## What's built so far

- "Poker Princes" title screen
- Admin picks a **future date** (native calendar picker)
- Admin picks a **time** (native time picker)
- **Confirm** button shows an alert and a green confirmation line

## Next features (pick one when you come back)

1. **Player list** — add friends by name, save to phone storage
2. **Venue / host** — whose house?
3. **Share invite** — WhatsApp / SMS the scheduled game
4. **Buy-in tracking** — log money in / out during the game
5. **Settlement view** — who pays whom at end of night

## Useful commands

```powershell
npx expo start           # start dev server
npx expo start --clear   # start with cleared cache (if things look stale)
npm install <package>    # add a regular library
npx expo install <pkg>   # add a library that needs a native module
```
