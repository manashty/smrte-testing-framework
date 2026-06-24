# smrtE Testing Engine Architecture

## Local Development

1. Copy `.env.example` to `.env`.
2. Start Docker Desktop.
3. Run `docker compose up -d postgres`.
4. Run `npm run db:migrate`.
5. Run `npm run db:seed`.
6. Run `npm run dev:full`.
7. Open `http://127.0.0.1:5173`.

## Database

PostgreSQL is accessed through Prisma. The schema includes users/tester profiles, products, features, requirements, test categories, prompt templates, releases, release features, campaigns, generated missions, assignments, submissions, attachments, defects, tester scores, gamification events, schedules, and audit logs.

Markdown files under `testing-engine/` are imported with `POST /api/markdown/sync` or `npm run db:seed`.

## API

The Express API runs on port `4000` locally. Vite proxies `/api/*` to the API during development.

Important endpoints:

- `GET /api/bootstrap`
- `GET/POST/PATCH /api/products`
- `GET/POST/PATCH /api/features`
- `GET/POST/PATCH /api/releases`
- `GET/POST/PATCH /api/campaigns`
- `GET/POST/PATCH /api/testers`
- `POST /api/markdown/sync`
- `POST /api/assignments/generate`
- `GET /api/assignments?testerId=&date=`
- `PATCH /api/assignments/:id/accept`
- `PATCH /api/assignments/:id/skip`
- `POST /api/submissions`
- `POST /api/submissions/:id/evidence`
- `PATCH /api/defects/:id/review`
- `GET /api/dashboard/admin`
- `GET /api/dashboard/tester/:testerId`
- `GET/PATCH /api/gamification/settings`
- `POST /api/scheduler/run`

## Azure Container Apps

Recommended Azure resources:

- Azure Container App for the web/API container.
- Azure Container Apps Job for `npm run scheduler:run`.
- Azure Database for PostgreSQL Flexible Server.
- Azure Blob Storage later for uploaded evidence.

Environment variables:

- `DATABASE_URL`
- `PORT`
- `UPLOAD_DIR`

Deployment outline:

1. Build and push the Docker image.
2. Provision Azure Database for PostgreSQL.
3. Run Prisma migrations against the Azure database.
4. Deploy the Container App with `DATABASE_URL`.
5. Create a scheduled Container Apps Job using the same image and `npm run scheduler:run`.
