"""Re-encrypt stored credentials once, after the showcase copy gets its own keys.

The restored rows were encrypted with OLD_SECRET_KEY. The copy now uses its own
TOKEN_ENCRYPTION_KEY (or SECRET_KEY). Runs inside the api image as the database
superuser. A value that already opens with the new key is left alone, so a rerun
changes nothing. Values are never printed.
"""

import base64
import hashlib
import os
import sys

import psycopg
from cryptography.fernet import Fernet, InvalidToken
from psycopg import sql

COLUMNS = (
    ("provider_accounts", "access_token_encrypted"),
    ("provider_accounts", "refresh_token_encrypted"),
    ("provider_accounts", "config_encrypted"),
    ("public_form_keys", "token_encrypted"),
    ("social_images", "token_encrypted"),
)


def fernet(raw: str) -> Fernet:
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(raw.encode("utf-8")).digest()))


def opens(key: Fernet, token: bytes) -> bytes | None:
    try:
        return key.decrypt(token)
    except InvalidToken:
        return None


def main() -> int:
    old = fernet(os.environ["OLD_SECRET_KEY"])
    new = fernet(os.environ.get("TOKEN_ENCRYPTION_KEY") or os.environ["SECRET_KEY"])
    url = os.environ["DATABASE_ADMIN_URL"].replace("postgresql+psycopg://", "postgresql://", 1)
    changed = 0
    kept = 0
    with psycopg.connect(url) as conn:
        for table, column in COLUMNS:
            select = sql.SQL("select id, {col} from {tbl} where {col} <> ''").format(col=sql.Identifier(column), tbl=sql.Identifier(table))
            update = sql.SQL("update {tbl} set {col} = %s where id = %s").format(col=sql.Identifier(column), tbl=sql.Identifier(table))
            for row_id, value in conn.execute(select).fetchall():
                token = (value[3:] if value.startswith("v1:") else value).encode("utf-8")
                if opens(new, token) is not None:
                    kept += 1
                    continue
                plain = opens(old, token)
                if plain is None:
                    print(f"{table}.{column} row {row_id} opens with neither key. Nothing was changed.", file=sys.stderr)
                    conn.rollback()
                    return 1
                conn.execute(update, ("v1:" + new.encrypt(plain).decode("utf-8"), row_id))
                changed += 1
        conn.commit()
    print(f"Re-encrypted {changed} stored values. {kept} already used the new key.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
