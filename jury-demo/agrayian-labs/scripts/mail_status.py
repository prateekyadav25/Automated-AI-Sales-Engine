import os

import psycopg

url = os.environ["DATABASE_ADMIN_URL"].replace("postgresql+psycopg://", "postgresql://", 1)
with psycopg.connect(url) as conn:
    row = conn.execute(
        """
        select status, last_error, length(access_token_encrypted), length(refresh_token_encrypted)
        from provider_accounts
        where provider = 'google' and deleted_at is null
        order by updated_at desc
        limit 1
        """
    ).fetchone()
if row is None:
    print("none")
else:
    status, error, access_len, refresh_len = row
    print(status, "access", access_len, "refresh", refresh_len)
    print((error or "")[:300])
