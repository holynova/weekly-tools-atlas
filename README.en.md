[简体中文](./README.md)

# Trend Weekly Resource Index

Find tools, websites and articles featured in issues 226–275 of [Trend Weekly](https://weekly.tw93.fun/). The index keeps the original issue link and section for every mention.

**[Open the index](https://tools.xiaosang.cc/weekly-tools-atlas/)** · [GitHub](https://github.com/holynova/weekly-tools-atlas)

![Resource list and filters](./assets/screenshot.png)

## Browse

Search titles, descriptions, domains or issue numbers. Filter by group, type or source section. The snapshot covers 50 issues, 309 mentions and 263 distinct resources.

## Run locally

```sh
npm run dev
npm test
```

Open http://127.0.0.1:4173/. The app needs no third-party dependencies. Run `npm run refresh` to rebuild the selected issue range from the publisher’s public API. The refresh preserves the existing snapshot on request failure.

## Deploy

The tools hub serves `index.html`, `app.js`, `styles.css` and `data/catalog.json` from the verified commit on the default branch.

![QR code for the live index](./assets/qr.png)
