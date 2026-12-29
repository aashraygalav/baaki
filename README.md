# baaki.

An Android-first student expense tracker built with React Native, Expo and TypeScript. Track spending in rupees, split purchases with friends and plan bills against a weekly, monthly or custom budget. The Android ledger uses SQLCipher and works offline.

<img alt="Home with remaining balance and pace chart" src="docs/home.png" width="23%"> <img alt="Budget allocations" src="docs/budget.png" width="23%"> <img alt="Interactive spending report" src="docs/insights.png" width="23%"> <img alt="Planner and upcoming bills" src="docs/planner.png" width="23%">

## Read the three Home views

Swipe the balance or tap a label. Tap the caption beneath a figure to see the calculation.

- **Budget** shows your remaining spending limit. Available cash excludes money reserved for goals.
- **Today** uses the lower of available cash and budget remaining, with unpaid bills through reset set aside. It divides the opening pool by the days left, including today, then deducts today's ordinary purchases. For example, ₹1,600 available, ₹2,000 of budget left and a ₹400 bill across 10 days gives ₹120 today. Spending ₹80 leaves ₹40.
- **Forecast** estimates cash at the end of this budget period, based on average everyday spending so far. It accounts for unpaid bills and projected recurrences separately. Future income is excluded. This estimate can be noisy early in a period.

The estimates never create transactions. A planned bill becomes an expense only after payment confirmation.

## Run the browser preview

Use Node.js 24 LTS. From this folder, run:

```powershell
npm.cmd ci
npm.cmd run web
```

The browser preview saves entries in site storage without Android encryption or device lock. Use fictional data here. **Try the April sample** opens a temporary demo that stays separate from setup and saved transactions.

## Encrypted file recovery

Open Home → Settings → Back up now. Store the generated recovery key somewhere separate, then export the encrypted .jwe file. Each export uses a fresh random 256-bit key. Keep the file and its matching key. baaki. cannot recover a lost key. To try this with fictional records, use the April sample.

From setup or Settings, select Restore backup, choose the file, and enter its key. Preview the date and record counts. On an existing ledger, confirm replacement only after saving any newer data separately. Restore keeps the destination device’s app lock setting. Review notification permissions on the new phone.

For the Android pilot, open Settings → Test reminder in 10 seconds. Allow notifications and send baaki. to the background. Verify the generic notification, repeat with notifications disabled, and check Planner for the in-app due list. Test an unpaid bill, then mark it paid and confirm that restarting leaves a single expense.

## Run on Android

On Windows, clone into a short path such as `D:\baaki` so the native C++ build stays within Windows path limits. Keep Reanimated and Worklets at the versions pinned for this Expo SDK.

Install dependencies with `npm.cmd ci`. With the Android SDK, a JDK and an emulator or phone connected, run `npm.cmd run android`. Restart Metro with `npm.cmd start` for later development sessions. SQLCipher requires a native build. [Expo SQLite documentation](https://docs.expo.dev/versions/latest/sdk/sqlite/#sqlcipher)

The native folders are generated locally. Expo config plugins keep the display name **baaki.** and the internal Gradle name **baaki**, and exclude the ledger and device key from Android backup. Keep signing keys, backups and recovery codes out of Git.

For a cold-start airplane mode test, install a build with its JavaScript bundle embedded. For local Android testing, use `npx.cmd expo run:android --variant release`. [Expo local development guide](https://docs.expo.dev/guides/local-app-development/)

## Try the ledger

- Set a monthly, weekly or custom budget, opening balance and category allocations. Open the dashboard to start with an empty history.
- Tap the small **+** beside **Quick add** to pin a name, price and category. Tap the pencil or long-press a tile to edit it. New taps use the new price. Earlier purchases keep the details they were saved with.
- Tap the bottom **+** to enter an amount and category. Save directly or expand the form for notes, payment labels, backdating and splits. Open a transaction to edit or delete it. **Undo** is available for ten seconds after a new entry.
- Tap the eye to hide amounts across the dashboard, shortcuts, charts and history. The privacy menu also offers device authentication in an Android build with a screen lock configured.
- Open the April sample and tap **Chai ₹40** twice to see aqua, amber and Signal Red. **Undo** reverses the changes.

## Try a period review

From setup, choose **Try a budget review** to open a fictional May budget with April ready to review. Open **Budget review pending**, then **Review last period**. Start fresh, carry an amount into a category in the next budget, or reserve available cash for a named goal. Reserving funds lowers available cash while keeping the recorded balance. Open the reviewed period to release the reserve.

Tap the available amount on Home to see the total balance, reserves and available cash. In **Budget**, tap an overage to prepare a transfer for that amount. You choose the source and confirm the move.

The **Budget** screen also lets you edit allocations, save a draft, move money between categories and rename or archive categories. Moves use only the amount still available in the source category. A new schedule starts after the active budget ends. The first period can be shorter if it needs to align with a new reset day, and it uses the saved base limit. Transactions recorded between custom periods still affect cash.

Use **Budget history** to see past results and confirmed decisions. Carryover applies only while the next budget is open. Cloud backup is planned for a later milestone.

## Explore spending

Open **Insights** or tap a date on the home chart. Use the arrows to change budget periods, or tap the period title to pick one. Pace, Categories and Share use the selected period. Planner has its own period selector. Open **View in history** for the day or category you picked. **View purchases through** opens the cumulative list for a pace comparison.

- **Pace** compares cumulative expenses with the planned amount through each date. Tap or drag on the line, or step through days with the arrows.
- **Categories** compares spending with the saved limits for that period. Select a bar to see how much remains or how far it went over.
- **Planner** combines daily spending and unpaid bills. Tap a day to see purchases or select today or a future date to add a bill. Tap the next bill to select its date. Only confirming payment creates an expense, dated today.
- **Share** shows each category’s percentage of total spending. Pick a slice or its matching row to inspect the purchases.

Use **View all** on Home to search by name or note and filter by dates, category, income or expense, and payment method. Income appears in history and cash totals. All four spending views exclude it. Edits return you to your previous selection.

## Checks

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run export:web
npx.cmd expo export --platform android --output-dir .expo/android-export
```

For the mobile browser checks, serve the web export on `http://127.0.0.1:8081/` (for example, `python -m http.server 8081 --bind 127.0.0.1 --directory dist`). With Chrome installed, run `npm.cmd run test:mobile` in another terminal. The checks use fresh profiles and fictional data, including the encrypted file round trip.

In an Android build, test enrollment, device unlock, app switching and relaunching in airplane mode. Verify that a new shortcut and edited expense persist, and that the pace color stays neutral while amounts are hidden.
