"""Copy one connected Google mailbox into the Agrayian workspace. Tokens are not printed."""

import os
import sys

import psycopg

COLUMNS = (
    "provider",
    "provider_account_id",
    "account_key",
    "status",
    "scopes",
    "access_token_encrypted",
    "refresh_token_encrypted",
    "token_expires_at",
    "last_history_id",
    "config_encrypted",
)


def connect(url: str):
    return psycopg.connect(url.replace("postgresql+psycopg://", "postgresql://", 1))


def main() -> int:
    with connect(os.environ["SOURCE_DATABASE_URL"]) as source, connect(os.environ["DATABASE_ADMIN_URL"]) as dest:
        row = source.execute(
            """
            select provider, provider_account_id, account_key, status, scopes,
                   access_token_encrypted, refresh_token_encrypted, token_expires_at,
                   last_history_id, config_encrypted
            from provider_accounts
            where provider = 'google' and deleted_at is null
            order by updated_at desc
            limit 1
            """
        ).fetchone()
        if row is None:
            print("no connected Google account on the source")
            return 1
        tenant_id = dest.execute("select id from tenants where slug = 'agrayian'").fetchone()
        admin_id = dest.execute("select id from users where email = 'admin@agrayian.demo'").fetchone()
        if tenant_id is None or admin_id is None:
            print("agrayian workspace is not seeded")
            return 1
        existing = dest.execute(
            "select id from provider_accounts where tenant_id = %s and provider = 'google' and deleted_at is null",
            (tenant_id[0],),
        ).fetchone()
        values = dict(zip(COLUMNS, row, strict=True))
        if existing is None:
            dest.execute(
                """
                insert into provider_accounts (
                    id, tenant_id, created_by, provider, provider_account_id, account_key, connected_user_id,
                    status, scopes, access_token_encrypted, refresh_token_encrypted, token_expires_at,
                    last_history_id, last_error, config_encrypted
                ) values (
                    gen_random_uuid(), %s, %s, %s, %s, %s, %s,
                    %s, %s, %s, %s, %s,
                    '', '', %s
                )
                """,
                (
                    tenant_id[0],
                    admin_id[0],
                    values["provider"],
                    values["provider_account_id"],
                    values["account_key"] or "default",
                    admin_id[0],
                    values["status"],
                    values["scopes"],
                    values["access_token_encrypted"],
                    values["refresh_token_encrypted"],
                    values["token_expires_at"],
                    values["config_encrypted"],
                ),
            )
            dest.commit()
            print("copied")
            return 0
        dest.execute(
            """
            update provider_accounts
            set status = %s, scopes = %s, access_token_encrypted = %s, refresh_token_encrypted = %s,
                token_expires_at = %s, provider_account_id = %s, config_encrypted = %s, last_error = ''
            where id = %s
            """,
            (
                values["status"],
                values["scopes"],
                values["access_token_encrypted"],
                values["refresh_token_encrypted"],
                values["token_expires_at"],
                values["provider_account_id"],
                values["config_encrypted"],
                existing[0],
            ),
        )
        dest.commit()
        print("updated")
        return 0


if __name__ == "__main__":
    sys.exit(main())
