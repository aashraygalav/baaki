<p align="center">
  <img src="docs/baaki.svg" width="100%" alt="baaki. — Offline budgeting for students">
</p>

<p align="center">
  <strong>How much can I spend today and still cover rent?</strong><br>
  Track spending in rupees, set money aside for bills and see how far your allowance will go.
</p>

<p align="center">
  <a href="https://github.com/aashraygalav/baaki/releases/download/v0.1.0-pilot.2/baaki-0.1.0-arm64-v8a.apk"><strong>Download the Android APK</strong></a>
  &nbsp; · &nbsp; <a href="https://github.com/aashraygalav/baaki/releases/tag/v0.1.0-pilot.2">Release notes &amp; checksum</a>
  &nbsp; · &nbsp; <a href="#run-from-source">Run from source</a>
</p>

<p align="center">
  <img src="docs/home.png" width="24%" alt="Home shows ₹2,040 of budget left and ₹1,640 available">
  <img src="docs/budget.png" width="24%" alt="Budget shows remaining amounts and overspending by category">
  <img src="docs/insights.png" width="24%" alt="Insights compares actual spending with the plan through 20 April">
  <img src="docs/planner.png" width="24%" alt="Planner combines daily purchases and an upcoming recharge">
</p>

## Try it on Android

**v0.1.0 pilot** · Android 7.0 or newer · ARM64 · Signed APK

Open the APK on your phone and select **Try the April sample**. The sample is separate from your own ledger. Use fictional data while testing this build.

The sample starts ₹40 below pace. Tap **Chai ₹40** once to reach the plan, then again to go ₹40 over. Watch the chart change from aqua to amber to red. **Undo** reverses the latest entry.

## Three ways to read your balance

Swipe the amount on Home to switch views. Tap a figure’s caption to see the calculation.

| View | What it tells you |
| --- | --- |
| **Budget** | How much of your spending limit remains. Available cash is shown separately, with savings goals set aside. |
| **Today** | How much you can spend today after upcoming bills. The calculation uses the smaller of your remaining budget and available cash. |
| **Forecast** | How much cash you may have at reset if your current spending continues. It accounts for unpaid bills and excludes future income. |

For example, with ₹1,600 available, ₹2,000 of budget left and a ₹400 bill due, you have ₹1,200 for the next 10 days. That gives you **₹120 today**. After an ₹80 lunch, Today shows **₹40**.

## Everyday use

- **Quick add** saves a name, amount and category for frequent purchases. Track cash, UPI or card payments and record repayments from friends.
- **Budget** supports weekly, monthly and custom periods. Move money between categories and decide what to carry forward at reset.
- **Insights** lets you explore spending pace, category limits and each category’s share. Select a chart entry to find the purchases behind it.
- **Planner** puts purchases and upcoming bills on one calendar. Set a reminder for rent or a recharge. A bill becomes an expense only when you mark it paid.

## Privacy and recovery

The Android app works offline without an account. It stores the ledger locally with SQLCipher. You can hide amounts or enable device authentication in Settings.

1. Open **Settings → Back up now**. Save the encrypted `.jwe` file and keep its recovery key separately.
2. Each export has its own key. **A lost key cannot be recovered.**
3. Select **Restore backup** from setup or Settings. Review the record counts before confirming. Restoring replaces the current ledger.

## Run from source

Use Node.js 24 and npm. For Android, install a JDK and the Android SDK, then start an emulator or connect a device.

```sh
git clone https://github.com/aashraygalav/baaki.git
cd baaki
npm ci
npm run android
```

The app uses React Native, Expo and TypeScript. Expo generates the Android project locally. SQLCipher requires a native build.

For a browser preview, run `npm run web`. The preview uses browser storage without Android encryption or device authentication. Use sample data only.

<details>
<summary>Run the checks</summary>

```sh
npm run typecheck
npm test
npm run export:web
```

For the mobile browser checks, serve `dist` at `http://127.0.0.1:8081/` with Chrome installed. Run `npm run test:mobile` in a second terminal. The tests use fictional ledgers and temporary browser profiles.

</details>

## Contributing

[Report a bug or suggest an improvement](https://github.com/aashraygalav/baaki/issues). Include the app version and steps to reproduce with sample data. Keep personal transactions, backup files, recovery keys and signing credentials out of issues and pull requests.

## License and credits

baaki. is open source under the [GNU General Public License v3.0](LICENSE) (`GPL-3.0-only`). [Third-party notices](NOTICE) cover the adapted UI elements and typeface.

[DM Sans](https://fonts.google.com/specimen/DM+Sans) · UI adaptations by [Gidarx](https://uiverse.io/Gidarx/clever-panther-6) and [Priyanshu Gupta](https://uiverse.io/PriyanshuGupta28/thin-hound-49) · Design guidance from [Unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky (CC BY 4.0).
