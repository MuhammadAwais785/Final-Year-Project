# Silent Screen Syndrome

Silent Screen Syndrome is a Final Year Project that helps guardians monitor and
support a child's communication, learning, mood, and progress.

The project has three parts.

- **Frontend** runs the React Native application on Android and iOS.
- **Backend** provides the REST API and storage with Node.js, Express and Supabase.
- **[Admin](Admin/README.md)** gives approved staff a vocabulary dashboard and a bilingual word library.
  Administrators can manage drafts, recordings, publication and revision history.

The main testing target is an Android emulator or a physical Android phone
connected through Android Studio.

## Project Requirements

Install these tools before starting:

1. **Node.js LTS** and npm
2. **Android Studio**
3. **Android SDK and Android Emulator**
4. **JDK 17**
5. **Supabase account** (PostgreSQL database)
6. **Git** (for team collaboration)

For Android Studio, make sure an Android SDK platform, SDK Platform-Tools,
Android SDK Build-Tools, and at least one emulator system image are installed.

## Project Structure

```text
silent-screen-syndrome/
├── Admin/
│   ├── public/              # Web app logo
│   ├── src/auth/            # Sign-in, recovery, session and access history
│   ├── src/words/           # Bilingual editor, audio, import and word history
│   ├── vite.config.js       # Local admin API proxy and shared asset paths
│   └── package.json         # Web dependencies and scripts
│
├── backend/
│   ├── src/
│   │   ├── config/          # Supabase client and database helpers
│   │   ├── controllers/     # Business logic
│   │   ├── middleware/      # Authentication, rate limiting, error handling
│   │   ├── models/          # Supabase data-access models and validators
│   │   ├── routes/          # REST API routes
│   │   └── server.js        # Backend entry point
│   ├── supabase/            # PostgreSQL schema and RLS SQL
│   ├── __tests__/           # Backend Jest + Supertest suite
│   ├── .env.example         # Environment variable template
│   └── package.json         # Backend dependencies and scripts
│
├── frontend/
│   ├── android/             # Android Studio project
│   ├── ios/                 # iOS native project
│   ├── src/
│   │   ├── api/             # Axios client and API functions
│   │   ├── assets/          # Images, audio, and animations
│   │   ├── components/      # Reusable UI components
│   │   ├── context/         # Shared application state
│   │   ├── modules/         # Feature modules
│   │   ├── navigation/      # Screen navigation
│   │   └── utils/            # Helpers and offline queue
│   ├── App.js               # Main React Native component
│   └── package.json         # Frontend dependencies and scripts
│
├── .gitignore
└── README.md
```

### Frontend Modules

The `frontend/src/modules` folder follows the project requirements:

- `m01_onboarding` - Guardian account, child profile, and language selection
- `m02_avatar` - Doctor avatar and text-to-speech integration
- `m03_games` - Object naming, color matching, and sound imitation games
- `m04_speech_ai` - Keyword spotting and speech clarity scoring
- `m05_vision_ai` - Face emotion and stress analysis
- [`m06_difficulty`](docs/module-6-difficulty.md) - Adaptive game levels, speech pace and suggested practice
- `m07_intervention` - Calming breaks, breathing, and parent alerts
- `m08_sync` - Offline storage, reconnect sync and per-child upload status
- `m09_dashboard` - Parent analytics and progress charts
- `m10_reports` - PDF report generation and sharing

## First-Time Setup

Run these commands from the project root in PowerShell:

```powershell
npm install --prefix backend
npm install --prefix frontend
Copy-Item backend\.env.example backend\.env
```

Open `backend\.env` and set real values from your Supabase project (**Project Settings → API**):

```env
PORT=5000
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
JWT_SECRET=use-a-long-random-secret
BREVO_API_KEY=your-brevo-api-key
BREVO_SENDER_EMAIL=your-verified-brevo-sender@your-domain.com
BREVO_SENDER_NAME=Silent Screen
CLIENT_ORIGIN=*
```

The backend uses Brevo to send 6-digit signup and password-reset codes. Signup
checks the domain's MX records and rejects known disposable domains. The server
holds the pending signup, including the password hash, in memory for 15 minutes.
It writes the guardian to Supabase only after the email code is confirmed.
The app then signs in using the original password. A successful resend replaces
the previous code. Five incorrect codes block further attempts for five minutes.

[Signup](docs/design/emails/verification.png) and
[password-reset](docs/design/emails/password-reset.png) messages include HTML
and plain text in English or Urdu. The linked previews use sample codes.

Use a verified Brevo sender. A personal Gmail sender cannot authenticate
`gmail.com` with Brevo, and Brevo may replace its sender address. For a domain
you control, [authenticate it in Brevo](https://help.brevo.com/hc/en-us/articles/12163873383186-Authenticate-your-domain-with-Brevo-Brevo-code-DKIM-DMARC)
and use a verified address on that domain for `BREVO_SENDER_EMAIL`. Gmail
[does not guarantee inbox placement](https://support.google.com/a/answer/81126?hl=en).

Run a single backend process while signup requests and attempt counters are in
memory. After a restart or deploy, request a new signup code. Users with pending
signups from older releases can register again with the same email to finish
verification. Existing verified accounts need no changes.

### Parent PIN

The first visit to Parent Portal asks the parent to enter a four-digit PIN twice.
Each guardian has a separate local PIN cache and lockout counter. Online unlocks
check the account PIN with the server. A network outage allows a previously cached
PIN to work offline. A server refusal or lockout never triggers offline fallback.

Creating or resetting a PIN requires an internet connection. The app checks
the account before offering setup and waits for the server to confirm the PIN
before caching it or opening Parent Portal. If the connection drops, reconnect
and tap **Try again**. The app discards unconfirmed PINs from older versions.
PINs already saved on the server still work. A disconnected phone can only
learn of a PIN change when it next contacts the server.

The [Parent Portal auto-lock](docs/parent-auto-lock.md) closes parent pages
when the app goes into the background. Unlocking returns to the portal home.
Save any edits before switching apps. Child Mode has no parent auto-lock.

### First visit

Silent Screen introduces speech practice, games and parent progress tracking
in three illustrated pages. Choose **Skip intro** to sign in or continue to
**Create account**. Use **View introduction** on the sign-in page to replay it.
See the [welcome flow and app icon notes](docs/welcome.md).
The [parent dashboard guide](docs/parent-dashboard.md) explains profile selection, progress and offline updates.

### Child consent and permissions

Select a child in Parent Portal, open **Consent & Permissions**, and confirm
the changes with the Parent PIN. Each child needs a saved microphone grant
and permission on this phone to use the games. The camera and sharing are
optional. Child Mode can use the saved choices offline.

See the [consent change log and device checklist](docs/consent-changes.md).

### Offline sync

Select a child in Parent Portal to see pending records and cloud totals. The app
retries when connectivity returns and when the app next opens. **Sync Now**
checks the selected child. The [offline sync notes](docs/offline-sync.md)
explain the count, retry behaviour and mobile checks. Rebuild the native app
after installing the new NetInfo dependency.

### Supabase schema

In your Supabase project, open **SQL Editor** and run `backend/supabase/schema.sql`
once to create the `guardians`, `child_profiles`, `sessions`, and `attempts`
tables with Row Level Security (RLS) enabled. Never commit `backend\.env` or
share your `SUPABASE_SERVICE_ROLE_KEY` or `JWT_SECRET`.

## Running the Application

### 1. Start the backend

Open a terminal in the project root:

```powershell
npm run dev --prefix backend
```

The API runs on:

```text
http://localhost:5000
```

You can test the server health endpoint in a browser:

```text
http://localhost:5000/api/health
```

### 2. Start the frontend Metro server

Open a second terminal:

```powershell
npm start --prefix frontend
```

### 3. Run on an Android emulator

1. Open Android Studio.
2. Open **Device Manager**.
3. Start an Android Virtual Device.
4. Keep the backend terminal running.
5. Run:

```powershell
npm run android --prefix frontend
```

The frontend uses `http://10.0.2.2:5000/api` for the Android emulator. The
address `10.0.2.2` points to the host computer from inside the emulator.

### 4. Run on a physical Android phone

1. Enable **Developer Options** and **USB debugging** on the phone.
2. Connect the phone with a USB cable and accept the debugging prompt.
3. Confirm that Android Studio detects the phone.
4. Find the computer's local IPv4 address with `ipconfig`.
5. Open `frontend/src/api/client.js`.
6. Replace `10.0.2.2` with the computer's IPv4 address, for example:

```js
export const API_URL = 'http://192.168.1.10:5000/api';
```

7. Keep the phone and computer on the same network.
8. Start the backend, start Metro, and run:

```powershell
npm run android --prefix frontend
```

If Windows Firewall blocks the connection, allow Node.js on the private
network.

## API Overview

The backend provides:

- `GET /api/health` - Process liveness check
- `GET /api/health/ready` - Database readiness check (verifies Supabase connectivity)
- `POST /api/auth/register` - Start or resend signup verification. Returns HTTP 202 with `email`, `registrationId` and `verificationRequired`.
- `POST /api/auth/verify-email` - Submit `email`, `registrationId` and the 6-digit `code` to create the account.
- `POST /api/auth/login` - Log in a guardian
- `POST /api/auth/logout` - Revoke active guardian tokens server-side
- `POST /api/auth/refresh` - Issue a fresh JWT bound to the current token version
- `POST /api/auth/forgot-password` - Request a single-use password reset code
- `POST /api/auth/reset-password` - Reset password with a valid code
- `GET /api/auth/me` - Get the currently authenticated guardian profile
- `PATCH /api/auth/me` - Update guardian name or preferred language (`en` / `ur`)
- `POST /api/auth/change-password` - Change guardian password
- `DELETE /api/auth/me` - Delete guardian account and cascade child data
- `PUT /api/auth/pin` - Set or reset the 4-digit parent PIN
- `POST /api/auth/pin/verify` - Verify the 4-digit parent PIN (5-attempt / 5-minute lockout)
- `GET /api/profiles` - Get the logged-in guardian's child profiles
- `POST /api/profiles` - Create a child profile (ages 3–7)
- `PUT/PATCH /api/profiles/:id` - Update a child profile
- `DELETE /api/profiles/:id` - Delete a child profile
- `GET/PUT /api/profiles/:id/avatar` - Read or update a child profile avatar
- `GET/POST /api/profiles/:id/consent` - Read or save versioned consent records
- `DELETE /api/profiles/:id/consent/derived-data` - Purge stress summaries & stress breaks upon consent withdrawal
- `GET/PUT /api/profiles/:id/goals` - Read or replace child learning goals atomically (BR-7)
- `GET/POST /api/profiles/:id/baselines` - Read or save baseline assessments (BR-6)
- `GET /api/games/activities` - List available speech games and metadata
- `GET /api/games/content` - Fetch bilingual EN/UR game prompts and clues
- `GET /api/games/baseline-checklist` - Fetch canonical bilingual M-01 baseline screening checklist
- `GET /api/games/levels/:childId` - Get server-derived adaptive level badges per game
- `GET /api/games/progress/:childId` - Get child stars, daily milestone, and per-activity stats
- `GET /api/games/sessions/:childId` - Get child game session history (supports `?activity=`, `?limit=`, `?offset=`)
- `POST /api/games/sessions` - Submit a single game round and attempts (BR-20 allowlist)
- `GET /api/interventions/stress/:childId` - Read derived stress summaries for a child
- `POST /api/interventions/stress` - Record consent-gated derived stress summary
- `GET /api/interventions/breaks/:childId` - Read break events for a child
- `POST /api/interventions/breaks` - Record a calming or manual break event
- `POST /api/interventions/breaks/:id/acknowledge` - Mark a break alert acknowledged by a guardian
- `POST /api/sync` - Upload offline `{ sessions, attempts, stressSummaries, breakEvents }` records (bounded batches, strict BR-20 allowlist)
- `GET /api/sync/status` - Read server sync timestamps and record counts (supports `?childId=`)
- `GET /api/reports` - Get learning session, attempt, stress, and break records (supports `?childId=`)
- `GET /api/reports/dashboard/:childId` - Get M-09 Parent Dashboard computed analytics
- `GET /api/reports/summary/:childId` - Get period summary report (`7d` / `14d` / `30d` / `custom`) with bilingual Share text
- `GET /api/reports/export/:childId` - Export progress report in `pdf`, `html` (EN/UR RTL printable), `text`, or `json` format

Protected endpoints require this header:

```text
Authorization: Bearer <JWT_TOKEN>
```

## Team Development Rules

- Keep backend code inside `backend/src`.
- Keep mobile code inside `frontend/src`.
- Add new screens to the correct module folder.
- Put reusable UI in `frontend/src/components`.
- Put API calls in `frontend/src/api`; do not call Axios directly from every
  screen.
- Do not commit `.env`, `node_modules`, build folders, or personal credentials.
- Before sharing changes, run the app on an emulator or phone and describe what
  you tested.
- Use clear commit messages and create separate branches for major features.

## Common Commands

```powershell
# Install dependencies
npm install --prefix backend
npm install --prefix frontend

# Start backend in development mode
npm run dev --prefix backend

# Start Metro
npm start --prefix frontend

# Build and run Android
npm run android --prefix frontend

# Verify Supabase schema tables and v6 RPC functions
npm run check:db --prefix backend

# Run backend tests
npm test --prefix backend

# Run frontend lint
npm run lint --prefix frontend

# Run frontend tests
npm test --prefix frontend
```

## Troubleshooting

- **Supabase connection or permission error:** Check `SUPABASE_URL` and
  `SUPABASE_SERVICE_ROLE_KEY` in `backend\.env`, verify you ran
  `backend/supabase/schema.sql` (and `migration_v6_production_hardening.sql` on
  older databases) in the Supabase SQL Editor, and run `npm run check:db --prefix backend`.
- **Emulator cannot reach the API:** Use `10.0.2.2`, not `localhost`.
- **Phone cannot reach the API:** Use the computer's local IPv4 address and
  keep both devices on the same Wi-Fi network.
- **Android build error:** Check that Android Studio, SDK tools, JDK 17, and
  environment variables are configured correctly.
- **Metro cache issue:** Stop Metro and run
  `npx react-native start --reset-cache` from `frontend`.
