# Pidilite | Plastic Procurement Dashboard

A single-page procurement dashboard for the supplied workbook. The React and Vite app lives in `frontend/`. The Express API and MongoDB importer live in `backend/`. Vercel uses `api/` to serve the Express routes.

## Run locally on Windows

Use Node.js 24 and npm. Run these commands from the repository root. After copying the template, set `MONGODB_URI` in the ignored `.env` file to the Atlas connection string for `pidilite_procurement` before running the import.

```powershell
npm.cmd ci
Copy-Item .env.example .env
npm.cmd run import -- 'C:/Users/AniketYadav/Downloads/PIL_Plastic Procurement.xlsx'
npm.cmd run build
npm.cmd start
```

Open http://127.0.0.1:4173/dashboard. For hot reload, keep the API running on port 4173 and run `npm.cmd run dev` in a second terminal.

The API binds to loopback. This workspace started without an authentication system. A shared deployment requires access controls suitable for internal vendor data. Store the workbook outside the project and keep the database URI on the server.

## CI and deployment

GitHub Actions runs lint, TypeScript, the frontend build, and an API module smoke check on pull requests and pushes to `main`. CI uses no Atlas credentials or workbook. The connected Vercel project deploys `main` from the repository root and also runs lint and TypeScript as part of its build.

Set `MONGODB_URI` as a Production secret in Vercel and redeploy after changing it. Import the workbook separately with `npm run import` so only the Atlas database receives the records. Use a read-only Atlas account for the deployed dashboard when the importer has its own credentials.

## Verification

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd test
```

The browser tests use an imported database and start their own app server. Set `TEST_PORT` to select an available test port. Set `PLAYWRIGHT_CHROMIUM_PATH` to use an existing compatible Chromium executable.

To rerun independent workbook reconciliation with the dashboard server running, install `openpyxl` into your Python environment and run:

```powershell
python tests/reconcile.py 'C:/Users/AniketYadav/Downloads/PIL_Plastic Procurement.xlsx'
```

### Reconciliation for FY 2025–26

| Measure | Plastic MT | Recycled MT |
|---|---:|---:|
| FY total | 30,554.512934984 | 720.5474265 |
| Category I | 23,097.30618186 | 720.5474265 |
| Category II | 5,435.905218854 | 0 |
| Category III | 1,031.10008427 | 0 |
| NA and NP combined | 990.20145 | 0 |
| January 2026 | 2,503.052767885 | 60.2450949 |

- Imported 146,235 valid source rows spanning 1 April 2025 through 31 March 2026. Two empty rows were skipped. No accepted rows had a GRN month mismatch.
- Matched all 1,937 reference cells across 148 displayed vendor rows and the grand total. The reference pivot includes Categories I–III and orders columns January through December. The dashboard covers all categories by default and orders months April through March.
- The dashboard displays the two source capitalizations of one vendor as distinct rows. The reference pivot groups those case variants together. Reconciliation follows Excel's grouping for that comparison. The unfiltered dashboard has 224 source vendor labels.
- The source includes 75,483 nonnumeric Plastic values and 75,483 valid Recycled text-zero values. The import retained 775 Plastic and 36 Recycled negative adjustments. Running the same import again left the active dataset unchanged.
- The workbook, raw GRN rows and private MongoDB URI stay on the server. Screenshots containing vendor names are local artifacts.

## 90-second client walkthrough

1. **0–20 seconds · Overview.** Point out FY 2025–26. Read the two headline totals in MT and explain that the remaining cards break each metric down by EPR category.
2. **20–40 seconds · Trend.** Start with the shared MT axis. Switch to Recycled to see its month-by-month pattern. Use Separate scales when comparing the shapes of both trends.
3. **40–55 seconds · Categories.** Show that Category I contributes the recycled total. Explain the additional 990.20 MT of Plastic in Other / uncategorized using the category data view.
4. **55–75 seconds · Suppliers.** Use the vendor search in Monthly Procurement Breakdown to find a supplier from Top Vendors. Select a supplier to see its April through March chart and open View exact monthly quantities for the monthly values. The optional heatmap shows month-level activity across the ranked suppliers.
5. **75–90 seconds · Handoff.** Export the filtered breakdown and open Data & definitions to show the workbook source, period, and how the dashboard handles zero and missing data.
