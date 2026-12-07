# CPO Honda CR-V & Kia Sorento Dashboard

A static, no-build dashboard for browsing Certified Pre-Owned Honda CR-V and Kia Sorento listings near Southport, NC (100 mi) and the Raleigh-Cary-Durham triangle. Vanilla HTML/CSS/JS, no npm, no framework.

**Data date: 2026-12-07.** The data is a snapshot: prices and availability change, and many records come from model-summarized pages and were not verified on detail pages. Always confirm with the dealer. See the "Data sources & gaps" section in the app: no Southport-area Sorento listings were found, and Southport CR-V coverage is Cars.com only (Myrtle Beach SC / Lumberton NC).

Features: filters and sorting, card and table views, detail panel with all fields, compare up to 4, localStorage shortlist, price-vs-mileage chart, CPO program terms, model-year guidance. Duplicate records are hidden by default; you can turn this off in the filters. A record counts as a duplicate if it has the same listing URL as another record, or if it is the same car on two sites (same model, year, price and mileage). The page keeps the record with the most detail and fills its missing fields from the duplicate. That leaves 48 unique listings out of 61 records. A "Check certification" badge marks listings that look like they aren't factory-certified: anything over 80,000 miles, and one Cars.com listing whose page says it is certified by a third party.

## View locally

```
python3 -m http.server 8000
```
Then open http://localhost:8000/ (opening index.html directly via file:// will not load the JSON).

## Deploy on GitHub Pages

1. Push this folder's contents to a GitHub repo (branch `main`).
2. Settings > Pages > Source: "Deploy from a branch", branch `main`, folder `/ (root)`.
3. Visit `https://<user>.github.io/<repo>/`. All paths are relative, so subpaths work.

## Files

- `index.html`, `assets/app.js`, `assets/style.css`
- `data/listings.json`: scraped listings (values unaltered; derived fields id, area_labels, years_note, value_flag are computed in JS)
- `data/meta.json`: generated date, search areas, CPO program terms, sources tried
