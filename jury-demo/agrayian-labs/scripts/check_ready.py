import os

import psycopg

url = os.environ["DATABASE_ADMIN_URL"].replace("postgresql+psycopg://", "postgresql://", 1)
with psycopg.connect(url) as conn:
    print("products", conn.execute("select sku from products where sku in ('ERP-SYS','REV-OS') order by sku").fetchall())
    print("search_leads", conn.execute("select count(*) from leads where provider_ref like 'agrayian-search:%'").fetchone()[0])
    print("brand", conn.execute("select company_name, website_url from brand_profiles").fetchall())
