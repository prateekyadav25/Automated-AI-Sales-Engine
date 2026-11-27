import os

import psycopg

url = os.environ["DATABASE_ADMIN_URL"].replace("postgresql+psycopg://", "postgresql://", 1)
with psycopg.connect(url) as conn:
    conn.execute(
        """
        update provider_accounts
        set status = 'connected', last_error = ''
        where provider = 'google' and deleted_at is null
        """
    )
    conn.commit()
print("marked connected")
