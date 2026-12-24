# vegeprep — Vegetarian Meal Planning, Prep & Smart Grocery App

A cross-platform **React Native (Expo Router + TypeScript)** mobile application for healthy, 100% vegetarian meal planning, batch-cooking with linked leftovers, automated aisle-grouped grocery lists, and Gemini Vision fridge-photo recipe discovery.

## Core Architecture

- **Framework**: Expo Router (`app/`), React Native, TypeScript (`strict: true`)
- **Design System**: Editorial warm alabaster (`#FAF9F6`), deep sage (`#2D6A4F`), roasted terracotta (`#D96B43`), Playfair Display + Plus Jakarta Sans (`src/theme/tokens.ts`)
- **State Management**: Zustand persisted store (`src/store/useVegeprepStore.ts`) with atomic cascades across meals, leftovers, groceries, and rating stats
- **Domain Engines** (`src/domain/`):
  - `vegetarianGuard.ts` — Non-negotiable 100% vegetarian runtime filter blocking meat, poultry, fish, shellfish, animal broths, fish/oyster sauce, and gelatin
  - `leftoverEngine.ts` — Batch-serving math (`batchServingsToCook = 1 + active leftovers`), automatic earliest-leftover promotion when a cook day is closed/skipped
  - `groceryEngine.ts` — Automatic aisle-grouped shopping list with unit normalization (`tsp`/`tbsp`/`cup`, `g`/`kg`, `ml`/`l`), zero double-counting of leftovers, provenance breakdown, and preserved checkboxes/manual items
  - `plannerEngine.ts` — Anti-repetition weekly menu generator enforcing cuisine diversity across 11 global cuisines, dietary filters, and rating weights
  - `ratingEngine.ts` — Idempotent 1–5 star ratings and separate `"did_not_eat"` tracking (never penalizes a recipe's rating or weight)
- **Persistence & Modular Cloud Sync** (`src/repositories/`): Offline-first AsyncStorage out-of-the-box, with optional `firebase` or `supabase` sync via `.env`
- **Google Gemini AI** (`src/services/geminiService.ts`): `@google/genai` Interactions API using `gemini-helium` (fridge photo vision + strict JSON schema recipes) and `gemini-nano-banana-2.1` (editorial dish photography), plus instant smart offline fallback

## Getting Started

```bash
npm install
cp .env.example .env # Optional: add EXPO_PUBLIC_GEMINI_API_KEY for live Gemini Vision
npm start            # Launch Expo Dev Server (iOS, Android, Web)
```

## Verification & Tests

```bash
npm run typecheck    # Strict TypeScript check
npm test             # Vitest unit tests for all domain engines & edge cases
npx expo export --platform web
```
