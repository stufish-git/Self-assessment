# Self-employed tax calculator

A step-by-step UK Self Assessment calculator for sole traders on the cash basis. It works out income tax and Class 2 and Class 4 National Insurance for 2024/25, 2025/26 and 2026/27, with Scottish rates, simplified expenses (mileage, working from home, living at business premises), the £1,000 trading allowance, payments on account, and a Making Tax Digital sign-up guide.

It is a static Progressive Web App: open the GitHub Pages site on a phone and choose "Install" or "Add to Home Screen". It works offline after the first visit. Answers are saved only in the browser on that device.

## Files

- `index.html` – the app (step-by-step flow, results, Making Tax Digital guide)
- `calc.js` – the calculation engine and the yearly rates
- `manifest.webmanifest`, `sw.js`, `icon*` – PWA install and offline support

## Updating rates

Rates live in `YEARS` at the top of `calc.js`. After changing any file, bump `VERSION` in `sw.js` so installed copies pick up the change.

Estimates only, not tax advice. Rates checked against GOV.UK in December 2026.
