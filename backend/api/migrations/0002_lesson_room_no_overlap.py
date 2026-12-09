"""Кр. 3: конфликт аудитории блокирует сама база, а не только проверка в коде.

Исключающее ограничение PostgreSQL: два занятия в одной аудитории не могут пересекаться
по времени, даже если два оператора нажали «Поставить» одновременно.
На SQLite (режим вёрстки) ограничение не создаётся — там его нет.
"""

from django.db import migrations

CREATE = [
    "CREATE EXTENSION IF NOT EXISTS btree_gist",
    """ALTER TABLE lesson ADD CONSTRAINT lesson_room_no_overlap
       EXCLUDE USING gist (room_id WITH =, tstzrange(start_at, end_at) WITH &&)
       WHERE (room_id IS NOT NULL)""",
]
DROP = ["ALTER TABLE lesson DROP CONSTRAINT IF EXISTS lesson_room_no_overlap"]


def _run(statements):
    def run(apps, schema_editor):
        if schema_editor.connection.vendor != "postgresql":
            return
        with schema_editor.connection.cursor() as cur:
            for sql in statements:
                cur.execute(sql)

    return run


class Migration(migrations.Migration):
    dependencies = [("api", "0001_role_groups"), ("planner", "0004_schedulesettings")]
    operations = [migrations.RunPython(_run(CREATE), _run(DROP))]
