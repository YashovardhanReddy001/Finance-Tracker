# KFT (KYRs Fin Tracker)

An **offline-first** React Native (Expo) personal finance app for Android & Web, paired with a zero-dependency **Offline Laptop Viewer** (`kft-laptop-viewer.html`).

All financial math uses **integer paise** (`100 paise = ₹1`) to prevent floating-point rounding drift, and all data stays strictly on-device with **zero internet sync, zero background tasks, and zero background Android permissions**.

---

## Key Features

### 1. Dashboard & Natural-Language Chat Logger
- **Net Worth & Buckets**: Live Net Worth across active accounts (archived accounts are excluded from Net Worth) plus grouped totals for **Banks**, **Wallets**, and **Cash**.
- **Monthly Cashflow Hero**: Income, Expense, Net Savings, and Savings Rate (`%`).
- **Offline Chat Logger** (`DashboardScreen` quick bar & `ChatLoggerModal`): Log transactions or query balances in plain English without any AI API calls:
  - Expenses: `"i spent 30 rupees on chips"`, `"chai 20 cash"`, `"paid 2.5k rent from primary bank"`, `"29 dec chai 20"`
  - Income: `"got 50000 salary in primary bank"`, `"received 500 cashback in wallet 2"`
  - Transfers: `"transferred 3000 from primary bank to cash"`, `"withdrew 2000 atm"`, `"deposited 2000"`
  - Balance & Summary Queries: `"cash balance"`, `"bank balance"`, `"wallet balance"`, `"wallet 2 balance"`, `"spent today"`, `"this month summary"`
- **Budget Watch & Upcoming Bills**: Surfaces near-limit/exceeded budgets and upcoming/overdue recurring bills with one-tap **Mark Paid**.

### 2. Ledger (`TransactionsScreen`)
- Search by note, category, or account name.
- Filter by month (or **All** months), transaction type (`All Types`, `Expenses`, `Income`, `Transfers`), and account or account-type bucket (`Cash`, `All Banks`, `All Wallets`, `Cards`).
- Grouped by date with daily net totals.
- **Goal Savings consistency**: Goal-linked contributions (`goalId` set) deduct from the source account balance and show a subtle **`Goal Savings`** badge, while being excluded from expense totals, daily spend, and budgets so Ledger, Dashboard, Insights, and Budget Watch always match.

### 3. Planning (`PlanningScreen`)
- **Monthly Budgets**: Overall Monthly Cap (`__overall__`) and per-category limits with `Safe` (<75%), `Near Limit` (75–99%), and `Over Budget` (≥100%) alerts, plus **Copy Limits from Previous Month**.
- **Recurring Bills**: Weekly, monthly, or yearly schedules with end-of-month/leap-year date clamping, pause/resume toggle, and **Mark Paid** (logs an expense and advances `nextDueDateISO`).
- **Savings Goals**: Target amount, target date, progress bar, and **+ Contribute** (optionally deducting from an account via a `Goal Savings` transaction).
- Two-tap confirmation before deleting budgets, recurring bills, or savings goals.

### 4. Insights (`AnalyticsScreen`)
- 6-month Income vs. Expense bar chart.
- Expense / Income category breakdown donut chart.
- Monthly highlights: Top Expense Category, Largest Single Expense, and month-over-month spend comparison.

### 5. Accounts, Branding, Backup & Export (`AccountsSettingsScreen`)
- Customize **App Name**, optional **Subtitle**, and **Avatar** (Default logo, Initials monogram, Icon badge, or Custom Photo).
- Manage Bank, Digital Wallet, Cash, and Credit Card accounts (add, rename Primary/Secondary or any account, edit opening balance, archive/restore).
- Create and delete custom expense/income categories (two-tap confirmation on delete).
- **Exports**:
  - **CSV Ledger** (`kft-ledger-YYYY-MM-DD.csv`) — RFC 4180 compliant.
  - **Full JSON Backup** (`kft-backup-YYYY-MM-DD.json`) — includes accounts, categories, transactions, budgets, recurring bills, and savings goals (`schemaVersion: 1`, with legacy `rupeeflow` backup import support).
- **Cache Hygiene**: Stale `kft-ledger-*.csv` and `kft-backup-*.json` files in `Paths.cache` are automatically cleaned up on app startup.

### 6. Security & App Lock
- **4-digit PIN**: Stored in `expo-secure-store` (on mobile) using a per-device 16-byte random salt and 250-round SHA-256 stretching (`expo-crypto`), verified with constant-time comparison.
- **Biometrics**: Optional Fingerprint / Face unlock via `expo-local-authentication`.
- **Brute-Force Protection**: 30-second cooldown after 5 failed PIN attempts, persisted in protected storage and checked before keypad input on cold launch.
- **Auto-Lock & Privacy Curtain**: Configurable `Immediate`, `1 min`, or `Launch only` auto-lock modes, with a black privacy curtain when backgrounded (suppressed automatically during OS share/document-picker sheets).

### 7. Offline Laptop Viewer (`kft-laptop-viewer.html`)
- Open `kft-laptop-viewer.html` directly in any desktop browser—100% offline, in-memory only (nothing written to `localStorage` or browser history).
- Drag-and-drop a `.json` Full Backup or `.csv` Ledger exported from your phone (or click **Preview with Sample Data**).
- Features interactive 6-month trend bars, clickable category donut filters, budgets/bills/goals panels, multi-filter ledger search, dark/light mode, filtered CSV export, and **Lock / Clear View** to wipe memory immediately.

---

## Data Safety & Storage Architecture

- **Primary & Mirror Persistence** (`src/storage/repository.ts`):
  - Primary key: `kft_finance_state_v1`
  - Secondary mirror key: `kft_finance_state_backup_v1` (written only after primary save succeeds; used automatically as a fallback if primary data is corrupted or unreadable)
  - Legacy migration key: `rupeeflow_finance_state_v1`
- **Overwrite Protection** (`src/context/FinanceContext.tsx`):
  - If initial storage loading fails, `isSaveBlocked` is activated and automatic `saveFinanceState` writes are paused so corrupted/unreadable records are never silently overwritten with an empty state.
  - A non-dismissible **Retry Load** banner is shown on Load failure; transient Save failures show a dismissible **Retry Save** banner without discarding in-memory edits.
- **Backup Referential Integrity** (`src/utils/backup.ts`):
  - `parseAndValidateBackup` validates dates, amounts, transfer destinations, and account IDs—rejecting backups with dangling `tx.accountId` or transfer `toAccountId`, and falling back invalid `recurringBills.accountId` values to the first restored account.

---

## Project Structure

```text
finance-tracker-app/
├── App.tsx                          # Root shell, AppState lock/curtain lifecycle, startup cache cleanup
├── app.json                         # Expo config (v1.1.1, com.kyr.kft, zero background permissions)
├── package.json                     # Dependencies & scripts (typecheck, test, start, android, web)
├── kft-laptop-viewer.html           # Standalone offline desktop companion viewer
├── KFT-v1.1.1.apk                   # Prebuilt Android release APK (arm64-v8a + armeabi-v7a)
├── src/
│   ├── components/                  # BottomNavBar, Charts, ChatLoggerModal, LockScreen, QuickAddModal, etc.
│   ├── constants/                   # Default accounts, categories, theme palettes, spacing/radii
│   ├── context/FinanceContext.tsx   # Global state, paise computations, storage error & lock state
│   ├── screens/                     # Dashboard, Ledger, Planning, Insights, Accounts & Settings
│   ├── storage/                     # AsyncStorage repository (with mirror), SecureStore appLock, sampleData
│   ├── types/finance.ts             # TypeScript models (schema v1)
│   └── utils/                       # analytics, backup, branding, chatParser, currency, date, fileAdapter, pinLogic
└── tests/                           # Node tsx unit test suite (32 tests)
```

---

## Development & Testing

```powershell
# Install dependencies
npm install

# Run TypeScript typechecking
npm run typecheck

# Run unit tests (32 tests via tsx --test)
npm test

# Start Expo dev server / Web preview
npm start
npm run web
```

---

## Android APK Build & Size Notes

- Current release artifact: **`KFT-v1.1.1.apk`** (`versionCode 3`, `versionName "1.1.1"`, `minSdkVersion 24`, `targetSdkVersion 36`, `compileSdkVersion 37`).
- Built with `.\gradlew.bat assembleRelease "-PreactNativeArchitectures=armeabi-v7a,arm64-v8a" --no-daemon` inside `android/`.
- **Why the APK is ~38 MB**: Your app's Hermes JS bundle (`assets/index.android.bundle`) is ~1.99 MB. ~29.16 MB (~80%) comes from bundling uncompressed `.so` native libraries (`expo.useLegacyPackaging=false` in `android/gradle.properties`) for both `arm64-v8a` (17.19 MB) and `armeabi-v7a` (11.97 MB) so both 64-bit and 32-bit Android devices are supported without extracting native libraries on install.
- **Windows long-path note**: If building on Windows in a deep directory exceeds Ninja's 260-character path limit during CMake compilation, temporarily set a short `buildStagingDirectory` (e.g., `E:/kft-cxx`) and `-DCMAKE_OBJECT_PATH_MAX=245` during the Gradle build.
