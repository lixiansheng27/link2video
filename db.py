#!/usr/bin/env python3

import json
import sqlite3
import threading
from datetime import datetime
from pathlib import Path
from typing import Optional

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "data" / "videos.db"

_db_lock = threading.Lock()


def _utc_now_iso() -> str:
    return datetime.utcnow().isoformat(timespec="seconds") + "Z"


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = _get_conn()
    try:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS video_records (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                url         TEXT    NOT NULL,
                platform    TEXT    NOT NULL DEFAULT 'generic',
                title       TEXT    DEFAULT '',
                author      TEXT    DEFAULT '',
                duration    INTEGER DEFAULT 0,
                cover_url   TEXT    DEFAULT '',
                tags        TEXT    DEFAULT '[]',
                job_id      TEXT    DEFAULT '',
                status      TEXT    DEFAULT 'pending',
                error       TEXT    DEFAULT '',
                created_at  TEXT    NOT NULL,
                updated_at  TEXT    NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_vr_platform   ON video_records(platform);
            CREATE INDEX IF NOT EXISTS idx_vr_status     ON video_records(status);
            CREATE INDEX IF NOT EXISTS idx_vr_created_at ON video_records(created_at DESC);
        """)
        conn.commit()
    finally:
        conn.close()


def insert_record(url: str, platform: str, job_id: str) -> int:
    now = _utc_now_iso()
    tags = json.dumps([platform], ensure_ascii=False)
    with _db_lock:
        conn = _get_conn()
        try:
            cur = conn.execute(
                """INSERT INTO video_records
                   (url, platform, tags, job_id, status, created_at, updated_at)
                   VALUES (?, ?, ?, ?, 'pending', ?, ?)""",
                (url, platform, tags, job_id, now, now),
            )
            conn.commit()
            return cur.lastrowid
        finally:
            conn.close()


def update_record_on_complete(
    job_id: str,
    *,
    status: str,
    title: str = "",
    author: str = "",
    duration: int = 0,
    cover_url: str = "",
    error: str = "",
):
    now = _utc_now_iso()
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute(
                """UPDATE video_records
                   SET status=?, title=?, author=?, duration=?, cover_url=?,
                       error=?, updated_at=?
                   WHERE job_id=?""",
                (status, title, author, duration, cover_url, error, now, job_id),
            )
            conn.commit()
        finally:
            conn.close()


def get_record(record_id: int) -> Optional[dict]:
    conn = _get_conn()
    try:
        row = conn.execute(
            "SELECT * FROM video_records WHERE id=?", (record_id,)
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def list_records(
    *,
    page: int = 1,
    per_page: int = 20,
    tag: str = "",
    search: str = "",
    sort: str = "created_at_desc",
) -> tuple[list[dict], int]:
    conditions = []
    params: list = []

    if tag:
        conditions.append("tags LIKE ?")
        params.append(f'"%{tag}%"')

    if search:
        like = f"%{search}%"
        conditions.append("(title LIKE ? OR url LIKE ? OR tags LIKE ?)")
        params.extend([like, like, like])

    where_clause = (" WHERE " + " AND ".join(conditions)) if conditions else ""

    # P2: ORDER BY 白名单，防止注入
    allowed_sorts = {"created_at_desc": "created_at DESC", "created_at_asc": "created_at ASC"}
    order_clause = allowed_sorts.get(sort, "created_at DESC")

    conn = _get_conn()
    try:
        count_sql = "SELECT COUNT(*) FROM video_records" + where_clause
        total = conn.execute(count_sql, params).fetchone()[0]

        offset = (page - 1) * per_page
        select_sql = (
            "SELECT * FROM video_records"
            + where_clause
            + " ORDER BY " + order_clause
            + " LIMIT ? OFFSET ?"
        )
        rows = conn.execute(select_sql, params + [per_page, offset]).fetchall()

        return [dict(r) for r in rows], total
    finally:
        conn.close()


def update_tags(record_id: int, tags: list[str]) -> bool:
    conn = _get_conn()
    try:
        row = conn.execute(
            "SELECT platform FROM video_records WHERE id=?", (record_id,)
        ).fetchone()
        if not row:
            return False
    finally:
        conn.close()

    platform = row["platform"]
    if platform and platform not in tags:
        tags.insert(0, platform)

    now = _utc_now_iso()
    tags_json = json.dumps(tags, ensure_ascii=False)
    with _db_lock:
        conn = _get_conn()
        try:
            conn.execute(
                "UPDATE video_records SET tags=?, updated_at=? WHERE id=?",
                (tags_json, now, record_id),
            )
            conn.commit()
            return True
        finally:
            conn.close()


def delete_record(record_id: int) -> bool:
    with _db_lock:
        conn = _get_conn()
        try:
            cur = conn.execute(
                "DELETE FROM video_records WHERE id=?", (record_id,)
            )
            conn.commit()
            return cur.rowcount > 0
        finally:
            conn.close()


def all_tags() -> list[str]:
    conn = _get_conn()
    try:
        rows = conn.execute("SELECT tags FROM video_records").fetchall()
    finally:
        conn.close()

    tag_set: set[str] = set()
    for row in rows:
        try:
            tag_set.update(json.loads(row["tags"]))
        except (json.JSONDecodeError, TypeError):
            pass
    return sorted(tag_set)


def export_records(*, tag: str = "", search: str = "") -> list[dict]:
    records, _ = list_records(page=1, per_page=999999, tag=tag, search=search)
    return records
