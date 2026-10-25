# Kayvyas mobile: how to run and test

This app talks to the Kardox API in `apps/api`, so run the API first.

## 1. One-time setup

1. Install Node 20+ (check with `node -v`).
2. From the repo root install dependencies: `npm install`
3. From the mobile folder install dependencies: `npm install`
4. On your phone install **Expo Go** (Play Store or App Store).

## 2. Start the API (terminal 1)

```bash
cd /d E:\Kardox
npm run dev:api
```

It should say it is listening on port 4000.

> **Command Prompt tip:** `cd` does not change drives. Use `cd /d E:\Kardox`, or type `E:` first.
> In PowerShell plain `cd E:\Kardox` works.

## 3. Point the app at your computer (physical phone only)

1. Run `ipconfig` and note the **IPv4 Address** of your Wi-Fi adapter (for example `192.168.29.94`).
2. Create `E:\Kardox\mobile\.env` containing:

   ```
   EXPO_PUBLIC_API_URL=http://<your-ip>:4000
   ```

3. Phone and computer must be on the **same Wi-Fi**.
4. Check from the phone's browser: `http://<your-ip>:4000/api/v1/health` should show `{"status":"ok",...}`.
   If it does not load, allow Node.js through Windows Firewall (private networks).

The IP can change when your router reassigns it. If the app later says "Cannot reach the server", repeat steps 1-2.

Android emulator needs no `.env` (it uses `10.0.2.2:4000`). The iOS simulator needs a Mac.

## 4. Start the app (terminal 2)

```bash
cd /d E:\Kardox\mobile
npx expo start -c
```

`-c` clears the cache. Use it after changing `.env`. The first start takes about a minute.

## 5. Open it on your phone

- **Scan the QR code** that Expo prints: Expo Go (Android) or the Camera app (iPhone).
- **No QR code shown?** The terminal is probably not interactive. Run the command in a regular Command Prompt, PowerShell or Windows Terminal window, or in Expo Go choose **Enter URL manually** and type `exp://<your-ip>:8081`.
- **Cannot connect at all?** Try `npx expo start --tunnel` (it may ask to install `@expo/ngrok`; say yes). The API address in `.env` must still be reachable from the phone.

Press `r` in the Expo terminal to reload, `a` for an Android emulator, Ctrl+C to stop.

## 6. What to try

1. On the login screen tap **Use demo account (dev only)** for sample data, or sign up and complete onboarding to see the empty states.
2. Dashboard: net worth, attention items, spending donut, goals. Tap the bell and the ⋯ icon.
3. Analyze: run each tool and check the result cards.
4. Transactions: search, filters, month chips, **Add**.
5. Ask AI: try "Can I afford a 2 lakh bike?", then Show Me Why.
6. ⋯ menu: Financial Twin, Goals, History, Mode (Calm or Roast), Settings (light, dark, system theme), Security & Privacy, Sign Out.

## 7. Troubleshooting

| Symptom | Fix |
| --- | --- |
| "Cannot reach the server" | API not running, wrong IP in `.env`, different Wi-Fi, or firewall. Redo steps 2-3, then restart with `npx expo start -c`. |
| Phone cannot open Expo | Firewall is blocking port 8081 (allow Node.js), or use `--tunnel`. |
| "Use port 8082 instead?" | Answer `y`. |
| Old behaviour after code or `.env` edits | Restart with `npx expo start -c`. |
| Odd dependency errors | Delete `node_modules` in `mobile/`, run `npm install`, then `npx expo install --fix`. |

## 8. Release builds

```bash
npx eas-cli@latest build --platform android
npx eas-cli@latest build --platform ios   # needs an Apple developer account
```

## Known limitations

- Google and Apple sign-in are placeholders; only email and password work.
- Bank and card sync does not exist yet; details are entered manually.
- Roast Mode is saved and styled, but the server's reply wording does not change yet.
- The Financial Health score is an on-device estimate.
