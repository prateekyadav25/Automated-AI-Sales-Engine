import os

import psycopg

urls = {}
own = os.environ.get("DATABASE_ADMIN_URL", "")
if own:
    urls["this"] = own
urls.update(
    {
        "live": "postgresql://agrayian:jury-local-demo@host.docker.internal:5466/agrayian",
        "jury": "postgresql://agrayian:jury-local-demo@host.docker.internal:5446/agrayian",
    }
)
for name, url in urls.items():
    try:
        with psycopg.connect(url.replace("postgresql+psycopg://", "postgresql://", 1), connect_timeout=4) as conn:
            rows = conn.execute(
                "select status, count(*) from provider_accounts where provider = 'google' and deleted_at is null group by status"
            ).fetchall()
            print(name, rows or "none")
    except Exception as exc:
        print(name, type(exc).__name__, str(exc).splitlines()[0][:180])
