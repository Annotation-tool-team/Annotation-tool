import sqlite3
from contextlib import contextmanager

from .config import DB_PATH


@contextmanager
def db():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        yield connection
        connection.commit()
    finally:
        connection.close()


def init_db() -> None:
    with db() as con:
        con.executescript("""
        CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS classes (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, name TEXT NOT NULL, method TEXT NOT NULL CHECK(method IN ('ocr','recognition')));
        CREATE TABLE IF NOT EXISTS attributes (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, name TEXT NOT NULL, values_json TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS images (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, filename TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS annotations (id TEXT PRIMARY KEY, image_id TEXT NOT NULL REFERENCES images(id) ON DELETE CASCADE, class_id TEXT NOT NULL REFERENCES classes(id), bbox_json TEXT NOT NULL, attributes_json TEXT NOT NULL, created_by TEXT NOT NULL, created_at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE, kind TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL);
        """)
        # Lightweight migration for databases created before RunPod tracking.
        job_columns = {row["name"] for row in con.execute("PRAGMA table_info(jobs)")}
        if "pod_id" not in job_columns:
            con.execute("ALTER TABLE jobs ADD COLUMN pod_id TEXT")
        if "error_message" not in job_columns:
            con.execute("ALTER TABLE jobs ADD COLUMN error_message TEXT")
        if "export_id" not in job_columns:
            con.execute("ALTER TABLE jobs ADD COLUMN export_id TEXT")
        if "attribute_id" not in job_columns:
            con.execute("ALTER TABLE jobs ADD COLUMN attribute_id TEXT")
