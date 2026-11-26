# Jury demo — start here

The jury demo runs on its own disposable Docker stack, **agrayian-jury**. It has its own database, ports and volumes. The existing demo (`salesengine`, ports 3000/8002, Alembic 046, real leads) and isolated staging (`agrayian-staging`, ports 3010/8012) are never touched by anything in this folder.

All data in the jury stack is fictional sample data for **Northstar Digital Services** (an IT-services company). Every external provider is mock or disabled: no real email, WhatsApp, voice, Meta, Google, LinkedIn, GA4, ads, bookings, payments or paid AI.

## 1. Start (about 1 minute if images exist)

1. Start **Docker Desktop** and wait for "Engine running".
2. In PowerShell, from the repository root (`c:\Users\pc\Downloads\Website\Sales engine`):

   ```powershell
   powershell -ExecutionPolicy Bypass -File jury-demo\start-jury-demo.ps1
   ```

   The script starts only `agrayian-jury`, waits for the API and web app, and prints "Jury demo is ready."
3. Optional check (about 15 seconds, read-only):

   ```powershell
   powershell -ExecutionPolicy Bypass -File jury-demo\check-jury-demo.ps1
   ```

   It confirms health, the Northstar sign-in, read-only refusal (HTTP 403) and tenant isolation (HTTP 404 across tenants).

## 2. Sign in

| | |
|---|---|
| URL to open first | http://localhost:3020/login |
| Email | `admin@northstar.demo` |
| Password | `Agrarian!Demo1` (the repository's public seed demo password, used only for fictional local tenants) |

**The login form is pre-filled with `admin@agrayian.demo`.** That is a different seeded tenant (AGRAYIAN AI Labs). Clear the email field and type `admin@northstar.demo`. After sign-in, the sidebar must say **NORTHSTAR DIGITAL SERVICES**.

Other accounts (same password):

| Account | Role | Use |
|---|---|---|
| `admin@northstar.demo` (Aditi Rao) | Tenant Admin | Main presenter account |
| `seller@northstar.demo` (Karan Mehta) | Sales Rep | Owner of the Bluepeak deal and onboarding |
| `readonly@northstar.demo` (Neel Joshi) | Read Only | Show that approvals and edits are refused |
| `admin@agrayian.demo` | Tenant Admin of another tenant | Show tenant isolation (no Northstar data visible) |

## 3. Stop

```powershell
powershell -ExecutionPolicy Bypass -File jury-demo\stop-jury-demo.ps1
```

This stops containers only. Data is kept, and the next start brings back the same records. Never run `docker compose down -v` (that deletes the jury database), and never run commands against the `salesengine` or `agrayian-staging` projects.

## 4. If something goes wrong

| Symptom | Action |
|---|---|
| Browser shows "This site can't be reached" | Docker Desktop is not running, or the stack is stopped. Run the start script again. |
| Sidebar says AGRAYIAN AI LABS | You signed in with the pre-filled account. Sign out (bottom of sidebar) and sign in as `admin@northstar.demo`. |
| A page shows a loading skeleton for more than 10 seconds | Refresh once. If it persists, play the recording (`jury-demo\recording\jury-walkthrough.mp4`). |
| Start script says the API is not healthy | `docker compose -p agrayian-jury -f jury-demo\docker-compose.jury.yml logs api --tail 80` |
| Laptop restarted | Start Docker Desktop, then run the start script. Containers restart with the same data. |

Rebuild images only after code changes: `start-jury-demo.ps1 -Rebuild` (about 4 minutes, needs the Docker build cache or internet).

## 5. Files in this folder

| File | Purpose |
|---|---|
| `DEMO_READINESS.md` | What works, what is fixture data, what to avoid clicking |
| `DEMO_WALKTHROUGH.md` | The 12–15 minute live script, step by step |
| `PRESENTATION_OUTLINE.md` | 8 slides with speaker notes |
| `JURY_QA.md` | Likely jury questions with grounded answers |
| `recording/jury-walkthrough.mp4` | Backup screen recording of the real UI |
| `screenshots/` | Screenshots of every verified screen and the rendered creatives |
| `docker-compose.jury.yml` | The isolated stack definition |
| `fixtures/` | Scripts that created the Northstar story through the application's own API |
| `scripts/` | Page verification, screenshot and recording scripts (Playwright) |
