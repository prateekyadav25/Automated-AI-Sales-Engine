import os

import psycopg

url = os.environ["DATABASE_ADMIN_URL"].replace("postgresql+psycopg://", "postgresql://", 1)
with psycopg.connect(url) as conn:
    row = conn.execute(
        """
        select status, scopes like '%gmail.send%', scopes like '%gmail.readonly%',
               length(refresh_token_encrypted) > 10
        from provider_accounts
        where provider = 'google' and deleted_at is null
        limit 1
        """
    ).fetchone()
print(row)
