# IARE Faculty Attendance Portal — AI Experience Centre

A full-stack faculty attendance management and PDF reporting portal built for **Institute of Aeronautical Engineering (Autonomous)** — AI Experience Centre (B.Tech VI Semester).

## Key Features
- **Faculty-Only Authentication**: Secure username & password sign-in with scrypt password hashing and HMAC-signed HTTP-only session cookies.
- **All 929 Students Across 8 Batches Pre-Loaded**:
  - **Group A**: `A1` (116), `A2` (122), `A3` (86), `A4` (106)
  - **Group B**: `B1` (125), `B2` (127), `B3` (121), `B4` (126)
- **Fast Classroom Attendance Marking**: Date & session (`FN`/`AN`) selection, branch & skill/pat batch filters, instant search, bulk Mark Present/Absent, and remarks.
- **Official IARE PDF Reports**: Instant client-side vector PDFs for **Presentees List**, **Absentees List**, and **Consolidated Report**, formatted with the official IARE AI Experience Centre header, batch summary, and `DEAN - AIEC` signature block.
- **Excel Import & Export**: Upload updated `.xlsx`/`.csv` sheets anytime and export attendance sheets to `.xlsx`.
- **Dual Database Support**: Zero-config SQLite (`node:sqlite`) locally, and automatic PostgreSQL (`DATABASE_URL`) in cloud deployments.

---

## Initial Faculty Accounts
> Change default passwords after first login via **Settings → My Password**.

| Username | Role | Default Password |
| :--- | :--- | :--- |
| `coordinator` | Coordinator (can add/manage faculty) | `iare@2026` |
| `faculty` | Faculty | `faculty@2026` |
| `faculty1` – `faculty8` | Batch Faculty (`A1`–`B4` access) | `iare@2026` |

---

## Run Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

For production build locally:
```bash
npm run build
NODE_ENV=production npm start
```

---

## Deploy to Cloud

### Option 1: Render (Recommended — 1-Click Blueprint with Free PostgreSQL)
1. Push this folder (`iare-attendance-portal`) to a GitHub repository.
2. Go to [Render](https://render.com) → **New +** → **Blueprint** and connect your GitHub repo.
3. Render automatically detects `render.yaml`, provisions the free PostgreSQL database (`iare-attendance-db`), builds (`npm install && npm run build`), and starts (`npm start`).

### Option 2: Railway
1. Push this repo to GitHub and create a new project in [Railway](https://railway.app).
2. Add a **PostgreSQL** service and link `DATABASE_URL` to your web service.
3. Set `SESSION_SECRET` to a random 32+ char string and `NODE_ENV=production`.
4. Railway builds and runs `npm run build` / `npm start` automatically.
