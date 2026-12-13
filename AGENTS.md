This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint, typecheck and tests before declaring any task done.

## Project layout & navigation

Rectuzzle is a rectangle-splitting puzzle game with Classic and Endless modes and English/Turkish UI.

- The app does **not** use Expo Router. `App.tsx` keeps the current screen in a `useState` value (`Screen` type) and renders the matching screen component. Add a screen by extending that type and switch.
- `src/domain` holds the puzzle rules, `src/state` the game, progress and Endless logic, `src/storage` AsyncStorage persistence, `src/i18n` translations (keep `en.ts` and `tr.ts` in sync), `src/ui` screens and components, and `src/data/puzzles/classic.json` the generated puzzle catalog (re-create it with `npm run generate:puzzles -- --count N --seed S --prefix P`, never edit it by hand; the generator lives in `scripts/`).
- Tests live in `tests/` and run with `npx jest`.

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

`eas.json` defines three build profiles: `development` (internal debug build), `preview` (internal release build, APK on Android) and `production` (store build, build numbers auto-incremented remotely). The iOS bundle id is `com.pekcan.rectuzzle` (the old `com.canpekcan.rectuzzle` is held by a free personal team and cannot be used for the store) and the Android package is `com.canpekcan.rectuzzle`; do not change them.

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
