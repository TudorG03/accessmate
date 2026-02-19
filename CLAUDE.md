# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

AccessMate is an accessibility-first mobile navigation app for wheelchair users. It combines crowdsourced obstacle reporting, accessible route planning (custom A* pathfinding), accessibility reviews, and personalized activity recommendations.

## Repository Structure

```
backend/          # Deno + Oak REST API server
frontend/         # React Native + Expo mobile app
```

## Commands

### Backend (run from `backend/`)

```bash
deno task dev              # Run backend with all permissions (development)
deno task start            # Run with restricted permissions (production-like)
deno lint                  # Lint backend source
deno test --allow-env --allow-read --allow-write --allow-net  # Run tests
```

### Frontend (run from `frontend/`)

```bash
npm start                  # Start Expo dev server
npx expo run:android       # Build and run on Android
npx expo run:ios           # Build and run on iOS
npm test                   # Run Jest tests (watch mode)
```

## Environment Variables

### Backend (`backend/.env`)

```
MONGO_ATLAS_ADMIN_USER=    # MongoDB Atlas username
MONGO_ATLAS_ADMIN_PASS=    # MongoDB Atlas password
JWT_SECRET=                # JWT signing secret
JWT_EXPIRES_IN=            # Access token expiry in minutes (default: 15)
JWT_REFRESH_EXPIRES_IN=    # Refresh token expiry in days (default: 7)
GOOGLE_MAPS_API_KEY=       # Google Maps API key (Places, Directions)
PORT=3000                  # Server port
HOST=0.0.0.0              # Server host
```

### Frontend (`frontend/.env`)

```
BACKEND_HOST_ANDROID=      # Backend URL for Android (default: https://accessmate-backend.deno.dev)
BACKEND_HOST_IOS=          # Backend URL for iOS (default: https://accessmate-backend.deno.dev)
BACKEND_PORT=3000
GOOGLE_MAPS_API_KEY=       # Google Maps API key for map rendering
```

## Architecture

### Backend

**Entry point:** `backend/src/server.ts` → `backend/src/app.ts`

Oak application with routes mounted under these prefixes:
- `/auth` — Authentication (register, login, refresh token, profile management)
- `/api/markers` — Crowdsourced obstacle markers CRUD
- `/api/routing` — Accessible route calculation
- `/api/reviews` — Accessibility reviews for locations
- `/api/navigation-history` — User navigation history tracking
- `/api/type` — Obstacle/activity type enums
- `/api/recommendations` — Personalized place recommendations

**Pattern:** Each route module follows `router.ts` → `controller.ts` → service/model. Controllers handle HTTP, services contain business logic, models define Mongoose schemas.

**Key services:**
- `graph.service.ts` (~2100 lines) — The core routing engine. Fetches OSM data via Overpass API, builds a 2D grid, marks roads with Bresenham's algorithm, applies obstacle weights, runs A* pathfinding, then post-processes with multi-pass road snapping and Douglas-Peucker simplification. Falls back to Google Maps Directions API when the custom router can't find a path.
- `recommendation-orchestration.service.ts` — Orchestrates the recommendation pipeline: fetches user profile, gets candidate places from Google Places API, scores them via the recommendation engine, enhances with accessibility data from reviews.
- `recommendation-engine.service.ts` — Content-based filtering scoring. Combines category preferences (30%), location proximity (30%), temporal compatibility (20%), and quality ratings (30%).
- `accessibility-enhancement.service.ts` — Cross-references crowdsourced review data with user accessibility requirements (wheelchair, ramp, elevator, wide doors, accessible bathroom).
- `google-places.service.ts` — Wrapper around Google Maps Places API (nearby search, text search, place details, photos).

**Auth:** JWT access tokens (15 min) + refresh tokens (7 days). Middleware at `middleware/auth.middleware.ts` validates tokens and enforces roles (USER, MODERATOR, ADMIN).

**Database:** MongoDB Atlas via Mongoose. Key models: User (with accessibility preferences embedded), Marker, Review, NavigationHistory, UserProfile (behavioral), RecommendationCache.

### Frontend

**Routing:** Expo Router with file-based routing under `frontend/app/`:
- `(tabs)/` — Main tab navigation: map, my-markers, home, my-reviews, profile
- `admin/` — Admin dashboard (user management)
- `moderator/` — Moderator dashboard (review moderation)
- Auth screens are at the root level

**Root layout** (`app/_layout.tsx`) wraps the entire app with providers in this order: ThemeProvider → AuthProvider → NotificationProvider → ObstacleValidationProvider → LocationProvider

**State management:** Zustand stores with MMKV persistence, organized by domain:
- `stores/auth/` — Auth state, tokens, user data. Exposes hooks: `useAuth`, `useRole`, `useProfilePicture`
- `stores/location/` — GPS location tracking. Hook: `useLocation`
- `stores/marker/` — Obstacle markers CRUD + display logic. Hook: `useMarker`
- `stores/review/` — Accessibility reviews. Hook: `useReview`
- `stores/theme/` — Dark/light mode. Hook: `useTheme`

Each store domain follows: `*.store.ts` (Zustand store) + `*.service.ts` (API calls) + `hooks/use*.ts` (React hooks) + optional `*.utils.ts`.

**API layer:** Centralized Axios instance at `services/api.service.ts` with automatic token refresh via interceptors. All API calls go through this instance. Base URL configured in `constants/api.ts` with platform-aware defaults.

**Key frontend services (outside stores):**
- `tracking-manager.service.ts` — Singleton managing background location tracking via Expo TaskManager
- `notification.service.ts` / `notification-handler.service.ts` — Obstacle proximity notifications with 10-minute cooldown
- `accessible-route.service.ts` — Calls backend routing endpoint
- `places.service.ts` — Google Places search/details
- `recommendationService.ts` — Fetches personalized recommendations

**Styling:** NativeWind (TailwindCSS for React Native) with `global.css` imported in root layout. Theme colors managed via the theme store, not Tailwind config.

### Obstacle Routing Algorithm Flow

1. Define bounding box between origin and destination
2. Query Overpass API for pedestrian-relevant OSM ways (footway, path, pedestrian, etc.)
3. Build 2D grid (adaptive cell size: 2m, 4m, or 8m based on area, max 500k cells)
4. Mark road cells using Bresenham's line algorithm
5. Apply obstacle weights from user-reported markers (severity-based: stairs=5, construction=5, steep_incline=4, etc.)
6. Run A* pathfinding with road-quality cost function
7. Post-process: lightweight road snapping → Douglas-Peucker simplification → fine-tune alignment → enhanced road alignment
8. If custom routing fails, fallback to Google Maps Directions API

### Crowdsourced Validation

Obstacle markers include a `notThere` counter. When users approach a reported obstacle, they receive a notification asking to confirm/deny its existence. After 5 "not there" reports, the marker is automatically deleted.

## Development Workflow

### TDD (Test-Driven Development)

All new code and refactoring MUST follow TDD:

1. **Red:** Write a failing test that describes the desired behavior
2. **Green:** Write the minimum code to make the test pass
3. **Refactor:** Clean up while keeping tests green

Rules:
- Never write production code without a failing test first
- Tests go in `backend/src/__tests__/` mirroring source structure (e.g., `__tests__/middleware/error.middleware.test.ts`)
- Frontend tests go in `frontend/app/__tests__/` or colocated as `*.test.ts(x)`
- Run backend tests: `deno test --allow-env --allow-read --allow-write --allow-net` from `backend/`
- Run frontend tests: `npm test` from `frontend/`

### Refactoring Roadmap

Active refactoring follows `proposals/refactoring-roadmap-2026-02-13T1200.md`. See `review/code-review-2026-02-13T1200.md` for the full code review.

**Phase 0 status (security fixes): COMPLETE**
- P0.1 Password hashing (bcrypt): DONE
- P0.2 CORS configuration: DONE
- P0.3 Cookie security: DONE
- P0.4 Error response sanitization: DONE
- P0.5 Sensitive log removal: DONE
- P0.6 Rate limiting: DONE (per-endpoint: login 5/min, register 3/min, routing 10/min, general 60/min)

**Next: Phase 1 (Testing Infrastructure & Core Tests)**

### Error Handling Pattern

Controllers must NOT return raw error messages to clients. Use the centralized error middleware (`backend/src/middleware/error.middleware.ts`):
- Return generic messages to the client with an error ID for traceability
- Log full error details server-side only
- Map known error types (ValidationError, NotFoundError) to appropriate HTTP status codes
