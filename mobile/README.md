# Money & Maps mobile (Android + iOS)

Expo / React Native app for the Money & Maps backend API (`apps/api`). One codebase, builds for both platforms.

## Run

1. Start the API from the repo root: `npm run dev:api` (listens on port 4000).
2. In this folder: `npm install` then `npx expo start`.
3. Open on a device with **Expo Go**, or press `a` (Android emulator) / `i` (iOS simulator, macOS only).

### API address

| Where the app runs | URL used |
| --- | --- |
| Android emulator | `http://10.0.2.2:4000` (default) |
| iOS simulator | `http://localhost:4000` (default) |
| Physical phone | set `EXPO_PUBLIC_API_URL=http://<your-computer-LAN-IP>:4000` (see `.env.example`) |

The API must allow the app's origin in `APP_ORIGIN` only for browsers; native apps are not affected by CORS.

## Release builds

```bash
npx eas-cli@latest build --platform android   # .aab / .apk
npx eas-cli@latest build --platform ios       # needs an Apple developer account
```

## Layout

- `src/app` – screens (expo-router). `(tabs)` = Dashboard, Analyze, Transactions.
- `src/components` – UI kit, charts, scenario result view.
- `src/state` – auth, assistant mode (Calm/Roast). `src/theme.tsx` – light + dark palettes.
- Types come from `packages/shared-types` (type-only imports, no runtime coupling).
