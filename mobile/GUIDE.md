# Money & Maps mobile: how to run and test

This app talks to the backend API in `apps/api`, so run the API first.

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

1. On the login screen tap **Use demo account (dev only)** for sample data, or sign up (accept the Terms and the Privacy Notice separately) and complete onboarding.
2. Dashboard: **Safe to spend today** is at the top. Tap **Quick add** to record spending, income or savings (mark one-offs such as medical or trip). Tap **How?** for the full calculation, "Why did my limit change?", the savings target and **Can I afford…?**.
3. Import: ⋯ → Import statement (or the upload icon on Transactions). Approve the statement-import consent, pick a CSV (try `docs/samples/sample-statement.csv`), check the preview, import. Import the same file again: nothing is added.
4. ⋯ → Data consents: see the consent history and revoke it. Importing is then blocked.
5. Security & Privacy: notice versions you accepted, export, and **Delete account** (erases everything).
6. Analyze: run each tool and check the result cards.
7. Transactions: search, filters (Spent, Received, Saved, One-offs, Review), tap a row to retag or delete it.
8. Ask AI: try "Can I afford a 2 lakh bike?", then Show Me Why.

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
- There is no live bank or card sync (no Account Aggregator in V1). Data comes from manual entry or CSV import.
- Roast Mode is saved and styled, but the server's reply wording does not change yet.
- The Financial Health score is an on-device estimate.
