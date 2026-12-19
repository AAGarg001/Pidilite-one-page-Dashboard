# Pidilite | Packaging Footprint and Procurement

A single-page procurement dashboard for the supplied workbook. The React and Vite app lives in `frontend/`. The Express API and Neon PostgreSQL importer live in `backend/`. Vercel uses `api/` to serve the Express routes.

## Run locally on Windows

Use Node.js 24 and npm. Run these commands from the repository root. Set DATABASE_URL in the ignored .env file to your pooled Neon connection string. Keep TLS enabled.

```powershell
npm.cmd ci
if (!(Test-Path .env)) { New-Item -ItemType File -Path .env }
# Configure DATABASE_URL before continuing
npm.cmd run db:setup
npm.cmd run import -- 'C:/Users/AniketYadav/Downloads/PIL_Plastic Procurement.V3.xlsx'
npm.cmd run build
npm.cmd start
```

Open http://127.0.0.1:4173/dashboard#dashboard for packaging footprint or http://127.0.0.1:4173/dashboard#procured for procurement. For hot reload, keep the API running on port 4173 and run `npm.cmd run dev` in a second terminal.

For a fresh database, the footprint import also requires Python and openpyxl. Run `node backend/import-footprint.mjs "path/to/workbook.xlsx"` once. This creates the "Footprint Packaging" table from BOM, Calculation and Sales Statewise. It will stop if the table already exists.

The API binds to loopback. This workspace started without an authentication system. A shared deployment requires access controls suitable for internal vendor data. Store the workbook outside the project and keep the database URI on the server.

## CI and deployment

GitHub Actions runs lint, TypeScript, the frontend build, and an API module smoke check on pull requests and pushes to `main`. CI uses no Neon credentials or workbook. The connected Vercel project deploys `main` from the repository root and also runs lint and TypeScript as part of its build.

Set `DATABASE_URL` as a server-side Production secret in each connected Vercel project and redeploy. Use a read-only Neon role with USAGE on the public and procurement schemas, SELECT on the procurement tables and SELECT on `public."Footprint Packaging"`. Run the importers separately with a write role. The first setup needs schema creation privileges.

Verify that both `/api/years` and `/api/footprint` return HTTP 200 on the production domain. Protect the site and its API before sharing internal data.

The importer creates the schema if needed and publishes one active dataset transactionally. Identical active workbooks are skipped. Earlier datasets remain in procurement."Procured Data" and procurement."Procured Data metadata". Quantities use NUMERIC, with missing values stored as NULL.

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
python tests/reconcile.py 'C:/Users/AniketYadav/Downloads/PIL_Plastic Procurement.V3.xlsx'
```

### Reconciliation for FY 2025–26

| Measure | Plastic MT | Recycled MT |
|---|---:|---:|
| FY total | 30,554.512934984 | 3,281.22503427 |
| April 2025 | 2,670.53005189 | 255.254249555 |

- Imported 146,235 valid source rows spanning 1 April 2025 through 31 March 2026. Two empty rows were skipped. No accepted rows had a GRN month mismatch.
- Recycled quantities use column AJ, `Final Recycled qty (in MT)`. The material popup uses the eight light-blue source headers.
- The `Target Format` sheet provides 12 monthly PCR comparisons. Its FY target is 4,410 MT and its achieved quantity is 3,281.22503427 MT.
- The workbook, raw GRN rows and private Neon URL stay on the server. Screenshots containing vendor names are local artifacts.

## 90-second client walkthrough

1. **0–20 seconds · Overview.** Point out FY 2025–26. Read the two headline totals in MT and explain that the remaining cards break each metric down by EPR category.
2. **20–40 seconds · Trend.** Start with the shared MT axis. Switch to Recycled to see its month-by-month pattern. Use Separate scales when comparing the shapes of both trends.
3. **40–55 seconds · Categories and targets.** Use Category Composition to compare Categories I and II. Review the PCR target, achieved quantity, and attainment below it.
4. **55–75 seconds · Suppliers.** Use the vendor search in Monthly Procurement Breakdown to find a supplier from Top Vendors. Select the supplier and click a monthly bar to see the matching material records.
5. **75–90 seconds · Handoff.** Export the filtered breakdown and open Data & definitions to show the workbook source, period, and how the dashboard handles zero and missing data.
