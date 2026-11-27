"""Remove the search pass used to test the workspace, so the first button press is the first 20."""

import os

import psycopg

url = os.environ["DATABASE_ADMIN_URL"].replace("postgresql+psycopg://", "postgresql://", 1)
with psycopg.connect(url) as conn:
    lead_ids = conn.execute(
        "select id, contact_id, account_id from leads where provider_ref like 'agrayian-search:%'"
    ).fetchall()
    ids = [row[0] for row in lead_ids]
    contacts = [row[1] for row in lead_ids if row[1] is not None]
    accounts = [row[2] for row in lead_ids if row[2] is not None]
    if ids:
        children = conn.execute(
            """
            select rel.relname, att.attname
            from pg_constraint con
            join pg_class rel on rel.oid = con.conrelid
            join pg_attribute att on att.attrelid = con.conrelid and att.attnum = con.conkey[1]
            where con.confrelid = 'leads'::regclass and con.contype = 'f' and array_length(con.conkey, 1) = 1
            """
        ).fetchall()
        text_ids = [str(item) for item in ids]
        for table, column in children:
            conn.execute(
                f"delete from {table} where {column}::text = any(%s)",
                (text_ids,),
            )
        conn.execute("delete from ai_approvals where entity_type = 'lead' and entity_id = any(%s)", (text_ids,))
        conn.execute("delete from activities where entity_type = 'lead' and entity_id = any(%s)", (text_ids,))
        conn.execute("delete from leads where id = any(%s)", (ids,))
    if contacts:
        conn.execute("delete from contacts where id = any(%s)", (contacts,))
    if accounts:
        conn.execute(
            """
            delete from accounts
            where id = any(%s)
              and notes = 'Created by AI discovery. Review before outreach.'
              and not exists (select 1 from leads where leads.account_id = accounts.id)
            """,
            (accounts,),
        )
    conn.commit()
    print("removed", len(ids))
