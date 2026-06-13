# Poker Princes App — Full Spec

## Overview
A React Native (Expo) app for scheduling private poker nights among a fixed group of 6 friends in Israel.

## Members
- Benzi, Boaz, Dani, Igal, Oren, **Rami** (the developer)
- **Admins (extra powers):** Rami & Dani

## Tech Stack
- React Native (Expo)
- Firebase Firestore (real-time database)
- AsyncStorage (local name storage)
- WhatsApp deep links (pre-filled messages)

## Firebase Config
```js
const firebaseConfig = {
  apiKey: "AIzaSyBUPV67tgT6Cz-wI4YefTd3okFgiu2SGGY",
  authDomain: "poker-princes.firebaseapp.com",
  projectId: "poker-princes",
  storageBucket: "poker-princes.firebasestorage.app",
  messagingSenderId: "902052923919",
  appId: "1:902052923919:web:4007a275531bb8b687f17a"
};
```
- Firestore region: us-central1
- Mode: test mode

## Screens (6 total)

### 1. Onboarding ✅ (done)
- User enters their name (saved to AsyncStorage)
- Name is used throughout the app to identify the member

### 2. Schedule ✅ (done)
- Date picker
- Time selection (20:00, 20:30, 21:00, 21:30)
- Host selection
- "Next → Game Details" button
- **Validation:** Cannot proceed if host is "TBD"
- "My Place" = organizer is hosting (valid)

### 3. Game Details ✅ (done)
- Exchange rate (1 NIS = X chips): 10, 20, 40
- Blinds: 5/10, 10/20, 20/40
- Rebuy chips: 25, 50, 100
- Last rebuy time: 00:00, 00:30, 01:00
- Share invite button

### 4. RSVP Screen (to build)
- Members see game details
- Tap ✅ I'm in / ❌ Can't make it
- On RSVP → WhatsApp opens with pre-filled message:
  e.g. "Oren: ✅ I'm in!" sent to group
- Game auto-confirms when 5/6 accept
- Admins (Rami & Dani) can force-confirm with any number

### 5. Snacks & Drinks Screen (to build)
- Appears after game is confirmed
- Everyone can VIEW the list
- Only confirmed attendees (✅ I'm in) can SELECT an item
- On selection → WhatsApp opens with pre-filled message:
  e.g. "Dani: 🍕 I'm bringing Pizza!"

#### Items list:
| Item         | Icon | Max claimants |
|--------------|------|---------------|
| Beer         | 🍺   | 2             |
| Wine         | 🍷   | 2             |
| Soft Drink   | 🥤   | 1             |
| Nuts & Seeds | 🥜   | 1             |
| Watermelon   | 🍉   | 1             |
| Pizza        | 🍕   | 1             |
| Chocolate    | 🍫   | 1             |
| Other        | ✏️   | 1 (free text) |

- Members CAN change their selection until game night
- Once ALL confirmed members have selected → event is locked & stored to history

### 6. History Screen (to build)
- Shows all past games
- Per game: date, time, host, attendees, who brought what, game details, Paybox link

## Business Rules

### Hosting
- "My Place" = organizer is hosting ✅ valid
- Any member's name = valid ✅
- "TBD" = BLOCKED ❌ cannot proceed

### Game Confirmation
- Auto-confirms when **5 out of 6** accept
- On confirmation → WhatsApp message sent to group 🎉

### Admin Powers (Rami & Dani only)
| Action | Everyone | Rami & Dani |
|--------|----------|-------------|
| Create a game | ✅ | ✅ |
| RSVP ✅/❌ | ✅ | ✅ |
| Cancel scheduled event | ❌ | ✅ |
| Override host selection | ❌ | ✅ |
| Force-schedule with < 5 accepts | ❌ | ✅ |

## WhatsApp Messages Triggered
1. 🎮 Game created → invite link sent to group
2. ✅/❌ Member RSVPs → "Name: ✅ I'm in!" or "Name: ❌ Can't make it"
3. 🎉 Game confirmed → announcement to group
4. 🍕 Member claims snack → "Name: 🍕 I'm bringing Pizza!"
5. 📤 Final summary → admin sends full event details + optional Paybox group link

## Firestore Structure
```
games/
  {gameId}/
    date, time, host, status, createdBy
    exchangeRate, blinds, rebuy, lastRebuy
    status: "pending" | "confirmed" | "cancelled" | "completed"
    rsvps: { Oren: true, Dani: false, ... }
    snacks: { pizza: "Oren", beer: ["Dani", "Rami"], ... }
    payboxLink: "https://..."
```

## Current App Code
- File: App.js
- Member images: assets/members/{name}.png
- 3 views currently: Onboarding, Schedule, Game Details
