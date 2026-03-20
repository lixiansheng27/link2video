#!/usr/bin/env python3
import argparse
import csv
import io
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.parse import quote, unquote, urlparse

from flask import Flask, Response, jsonify, render_template, request, send_from_directory
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address

import db as videodb
from input_parser import normalize_user_input_to_url

logger = logging.getLogger("web_app")

BASE_DIR = Path(__file__).resolve().parent
WEB_DOWNLOAD_DIR = BASE_DIR / "downloads" / "web"
COOKIE_FILE_PATH = BASE_DIR / "cookies.txt"
JOBS_LOCK = threading.Lock()
JOBS = {}

# ─── 安全配置 ────────────────────────────────────────────────
# Admin API 密钥，通过环境变量设置。未设置时不启用认证（本地开发用）。
ADMIN_API_KEY = os.environ.get("ADMIN_API_KEY", "")
# 下载文件最大保留时间（秒），默认 24 小时
DOWNLOAD_MAX_AGE = int(os.environ.get("DOWNLOAD_MAX_AGE", 86400))
# subprocess 最大执行时间（秒），默认 10 分钟
SUBPROCESS_TIMEOUT = int(os.environ.get("SUBPROCESS_TIMEOUT", 600))


def default_progress(stage: str = "queued", status_text: str = "任务排队中") -> dict:
    return {
        "stage": stage,
        "status_text": status_text,
        "downloaded_bytes": 0,
        "total_bytes": None,
        "percent": 0.0 if stage == "queued" else None,
        "speed_bps": None,
        "eta_seconds": None,
        "file_name": None,
        "updated_at": utc_now_iso(),
    }


def read_progress_file(progress_json: Path) -> dict | None:
    if not progress_json.exists() or not progress_json.is_file():
        return None

    try:
        with progress_json.open("r", encoding="utf-8") as file_obj:
            data = json.load(file_obj)
        if isinstance(data, dict):
            return data
        return None
    except Exception:
        return None


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def is_valid_url(url: str) -> bool:
    try:
        parsed = urlparse(url)
    except Exception:
        return False

    if parsed.scheme not in {"http", "https"}:
        return False
    if not parsed.netloc:
        return False
    return True


def get_site(url: str) -> str:
    url_lower = url.lower()
    if "douyin.com" in url_lower:
        return "douyin"
    if "bilibili.com" in url_lower or "b23.tv" in url_lower:
        return "bilibili"
    if "youtube.com" in url_lower or "youtu.be" in url_lower:
        return "youtube"
    return "generic"


def create_job(url: str) -> tuple[str, Path, Path, Path]:
    job_id = uuid.uuid4().hex[:12]
    output_dir = WEB_DOWNLOAD_DIR / job_id
    output_dir.mkdir(parents=True, exist_ok=True)
    result_json = output_dir / "result.json"
    progress_json = output_dir / "progress.json"

    initial_progress = default_progress()
    try:
        with progress_json.open("w", encoding="utf-8") as file_obj:
            json.dump(initial_progress, file_obj, ensure_ascii=False)
    except Exception:
        pass

    with JOBS_LOCK:
        JOBS[job_id] = {
            "job_id": job_id,
            "url": url,
            "status": "queued",
            "created_at": utc_now_iso(),
            "updated_at": utc_now_iso(),
            "output_dir": str(output_dir),
            "result": None,
            "error": None,
            "stdout": None,
            "stderr": None,
            "progress": initial_progress,
            "progress_json": str(progress_json),
        }
    return job_id, output_dir, result_json, progress_json


def _sync_record_to_db(job_id: str, url: str):
    try:
        videodb.insert_record(url=url, platform=get_site(url), job_id=job_id)
    except Exception:
        pass


def update_job(job_id: str, **fields):
    with JOBS_LOCK:
        if job_id not in JOBS:
            return
        JOBS[job_id].update(fields)
        JOBS[job_id]["updated_at"] = utc_now_iso()


def get_job(job_id: str):
    with JOBS_LOCK:
        job = JOBS.get(job_id)
        return dict(job) if job else None


def build_file_links(job_id: str, result_payload: dict) -> dict:
    files = result_payload.get("files", [])
    enhanced = []
    for item in files:
        path = item.get("path")
        if not path:
            continue
        encoded_path = quote(path, safe="")
        enhanced.append({
            **item,
            "download_url": f"/api/files/{job_id}/{encoded_path}",
        })

    result_payload["files"] = enhanced
    return result_payload


def run_download_job(job_id: str, url: str, output_dir: Path, result_json: Path, progress_json: Path):
    update_job(job_id, status="running", progress=default_progress("running", "任务已启动，准备下载"))

    command = [
        sys.executable,
        str(BASE_DIR / "main_api.py"),
        url,
        "--output-dir",
        str(output_dir),
        "--output-json",
        str(result_json),
        "--progress-json",
        str(progress_json),
    ]

    try:
        proc = subprocess.run(
            command,
            cwd=str(BASE_DIR),
            capture_output=True,
            text=True,
            check=False,
            timeout=SUBPROCESS_TIMEOUT,  # P1: 防止进程永久挂起
        )

        stdout = proc.stdout.strip() if proc.stdout else ""
        stderr = proc.stderr.strip() if proc.stderr else ""
        latest_progress = read_progress_file(progress_json)

        if not result_json.exists():
            update_job(
                job_id,
                status="failed",
                error="No result.json generated by downloader",
                stdout=stdout,
                stderr=stderr,
                progress=latest_progress or default_progress("error", "下载失败：未生成结果文件"),
            )
            _update_record_from_result(job_id, "failed", {}, "No result.json generated by downloader")
            return

        with result_json.open("r", encoding="utf-8") as f:
            result_payload = json.load(f)

        result_payload = build_file_links(job_id, result_payload)

        status = result_payload.get("status", "error")
        if proc.returncode == 0 and status == "success":
            update_job(
                job_id,
                status="success",
                result=result_payload,
                error=None,
                stdout=stdout,
                stderr=stderr,
                progress=latest_progress or default_progress("success", "下载成功"),
            )
            _update_record_from_result(job_id, "success", result_payload, "")
        else:
            error = result_payload.get("error") or stderr or "Download failed"
            update_job(
                job_id,
                status="failed",
                result=result_payload,
                error=error,
                stdout=stdout,
                stderr=stderr,
                progress=latest_progress or default_progress("error", f"下载失败：{error}"),
            )
            _update_record_from_result(job_id, "failed", result_payload, error)

    except subprocess.TimeoutExpired:
        update_job(
            job_id,
            status="failed",
            error=f"下载超时（超过 {SUBPROCESS_TIMEOUT} 秒）",
            progress=default_progress("error", f"下载超时（超过 {SUBPROCESS_TIMEOUT} 秒）"),
        )
        _update_record_from_result(job_id, "failed", {}, "Download timeout")

    except Exception as exc:
        logger.exception("下载任务异常: %s", job_id)
        update_job(
            job_id,
            status="failed",
            error="内部错误，请重试",  # P1: 错误信息脱敏
            progress=default_progress("error", "下载失败：内部错误"),
        )
        _update_record_from_result(job_id, "failed", {}, str(exc))


def _update_record_from_result(job_id: str, status: str, result_payload: dict, error: str):
    try:
        meta = result_payload.get("metadata", {})
        videodb.update_record_on_complete(
            job_id,
            status=status,
            title=meta.get("title", "") or "",
            author=meta.get("author", "") or "",
            duration=meta.get("duration", 0) or 0,
            cover_url=meta.get("cover", "") or "",
            error=error,
        )
    except Exception:
        pass


# ─── 下载文件定时清理 ─────────────────────────────────────────
def _cleanup_old_downloads():
    """后台线程：定期清理超过 DOWNLOAD_MAX_AGE 的下载目录。"""
    while True:
        try:
            time.sleep(3600)  # 每小时检查一次
            if not WEB_DOWNLOAD_DIR.exists():
                continue
            cutoff = time.time() - DOWNLOAD_MAX_AGE
            for child in WEB_DOWNLOAD_DIR.iterdir():
                if not child.is_dir():
                    continue
                try:
                    mtime = child.stat().st_mtime
                    if mtime < cutoff:
                        shutil.rmtree(child, ignore_errors=True)
                        logger.info("清理过期下载目录: %s", child.name)
                except Exception:
                    pass
        except Exception:
            pass


# ─── Flask 应用 ───────────────────────────────────────────────
app = Flask(
    __name__,
    template_folder="templates",
    static_folder="static",
    static_url_path="",
)

# P0: 速率限制
limiter = Limiter(
    get_remote_address,
    app=app,
    default_limits=["60/minute"],
    storage_uri="memory://",
)


# ─── P0: Admin API 认证中间件 ─────────────────────────────────
@app.before_request
def _check_admin_auth():
    """保护 /api/admin/* 和 POST /api/cookies 路由。"""
    protected = (
        request.path.startswith("/api/admin")
        or (request.path == "/api/cookies" and request.method == "POST")
    )
    if not protected:
        return None

    # 未配置密钥时跳过认证（本地开发模式）
    if not ADMIN_API_KEY:
        return None

    token = request.headers.get("X-Admin-Key", "").strip()
    if token != ADMIN_API_KEY:
        return jsonify({"error": "unauthorized"}), 401


# ─── P1: 安全响应头 ──────────────────────────────────────────
@app.after_request
def _add_security_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    # CSP: 允许 self + Google Fonts CDN
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com; "
        "img-src 'self' data:; "
        "script-src 'self' 'unsafe-inline'; "
        "connect-src 'self'"
    )
    return response


# ─── 路由 ─────────────────────────────────────────────────────
@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


@app.post("/api/download")
@limiter.limit("5/minute")  # P0: 限制下载频率
def create_download():
    data = request.get_json(silent=True) or {}
    raw_input = str(data.get("url", "")).strip()

    if not raw_input:
        return jsonify({"error": "url is required"}), 400

    normalized_url = normalize_user_input_to_url(raw_input)
    if not normalized_url:
        return jsonify({"error": "invalid input, no http/https url found"}), 400

    if not is_valid_url(normalized_url):
        return jsonify({"error": "invalid url, only http/https is allowed"}), 400

    job_id, output_dir, result_json, progress_json = create_job(normalized_url)
    _sync_record_to_db(job_id, normalized_url)

    worker = threading.Thread(
        target=run_download_job,
        args=(job_id, normalized_url, output_dir, result_json, progress_json),
        daemon=True,
    )
    worker.start()

    return jsonify({
        "job_id": job_id,
        "status": "queued",
        "status_url": f"/api/jobs/{job_id}",
    }), 202


@app.get("/api/cookies")
def get_cookies_status():
    if not COOKIE_FILE_PATH.exists():
        return jsonify({
            "exists": False,
            "path": "cookies.txt",
        })

    stat = COOKIE_FILE_PATH.stat()
    china_tz = timezone(timedelta(hours=8))
    updated_at = datetime.fromtimestamp(stat.st_mtime, tz=china_tz).strftime("%Y-%m-%d %H:%M:%S (UTC+8)")
    return jsonify({
        "exists": True,
        "path": "cookies.txt",
        "size": stat.st_size,
        "updated_at": updated_at,
    })


@app.post("/api/cookies")
@limiter.limit("3/hour")  # P0: 限制 cookies 上传频率
def upload_cookies():
    file_obj = request.files.get("file")
    if file_obj is None:
        return jsonify({"error": "file is required"}), 400

    filename = (file_obj.filename or "").strip()
    if not filename:
        return jsonify({"error": "empty filename"}), 400
    if not filename.lower().endswith(".txt"):
        return jsonify({"error": "only .txt cookies file is allowed"}), 400

    content = file_obj.read()
    if not content:
        return jsonify({"error": "empty file"}), 400
    if len(content) > 2 * 1024 * 1024:
        return jsonify({"error": "file too large, max 2MB"}), 400

    COOKIE_FILE_PATH.write_bytes(content)

    return jsonify({
        "message": "cookies uploaded",
        "path": "cookies.txt",
        "size": len(content),
    })


@app.get("/api/jobs/<job_id>")
def get_download_job(job_id: str):
    if not re.fullmatch(r"[0-9a-f]{12}", job_id):
        return jsonify({"error": "invalid job id"}), 400

    job = get_job(job_id)
    if not job:
        return jsonify({"error": "job not found"}), 404

    progress_file = Path(job.get("progress_json", "")) if job.get("progress_json") else None
    if progress_file:
        latest_progress = read_progress_file(progress_file)
        if latest_progress:
            update_job(job_id, progress=latest_progress)
            job = get_job(job_id)

    return jsonify(job)


@app.get("/api/files/<job_id>/<path:filename>")
def get_download_file(job_id: str, filename: str):
    if not re.fullmatch(r"[0-9a-f]{12}", job_id):
        return jsonify({"error": "invalid job id"}), 400

    output_dir = WEB_DOWNLOAD_DIR / job_id
    if not output_dir.exists():
        return jsonify({"error": "job not found"}), 404

    output_dir_resolved = output_dir.resolve()

    candidate_names = []
    for name in (filename, unquote(filename)):
        if name and name not in candidate_names:
            candidate_names.append(name)

    for candidate in candidate_names:
        file_path = output_dir / candidate
        try:
            file_path.resolve().relative_to(output_dir_resolved)
        except Exception:
            return jsonify({"error": "invalid file path"}), 400

        if file_path.exists() and file_path.is_file():
            return send_from_directory(str(output_dir), candidate, as_attachment=True)

    # Backward-compatible fallback:
    # old URLs with an unescaped '#' get truncated by browsers, leaving only a prefix.
    prefix = candidate_names[0] if candidate_names else ""
    if prefix:
        prefix_matches = [
            path.name
            for path in output_dir.iterdir()
            if path.is_file() and path.name.startswith(prefix)
        ]
        if len(prefix_matches) == 1:
            return send_from_directory(str(output_dir), prefix_matches[0], as_attachment=True)

    return jsonify({"error": "file not found"}), 404


@app.get("/admin")
def admin_page():
    return send_from_directory(app.static_folder, "index.html")


@app.get("/api/admin/records")
def admin_list_records():
    page = request.args.get("page", 1, type=int)
    per_page = min(request.args.get("per_page", 20, type=int), 100)
    tag = request.args.get("tag", "").strip()
    search = request.args.get("search", "").strip()
    sort = request.args.get("sort", "created_at_desc")

    records, total = videodb.list_records(
        page=page, per_page=per_page, tag=tag, search=search, sort=sort
    )

    for r in records:
        if isinstance(r.get("tags"), str):
            try:
                r["tags"] = json.loads(r["tags"])
            except (json.JSONDecodeError, TypeError):
                r["tags"] = []

    return jsonify({
        "records": records,
        "total": total,
        "page": page,
        "per_page": per_page,
        "total_pages": (total + per_page - 1) // per_page if per_page else 1,
        "all_tags": videodb.all_tags(),
    })


@app.put("/api/admin/records/<int:record_id>/tags")
def admin_update_tags(record_id: int):
    data = request.get_json(silent=True) or {}
    tags = data.get("tags")
    if not isinstance(tags, list):
        return jsonify({"error": "tags must be a list"}), 400

    tags = [str(t).strip() for t in tags if str(t).strip()]

    if not videodb.update_tags(record_id, tags):
        return jsonify({"error": "record not found"}), 404

    record = videodb.get_record(record_id)
    if record and isinstance(record.get("tags"), str):
        try:
            record["tags"] = json.loads(record["tags"])
        except (json.JSONDecodeError, TypeError):
            record["tags"] = []

    return jsonify({"message": "tags updated", "record": record})


@app.delete("/api/admin/records/<int:record_id>")
def admin_delete_record(record_id: int):
    if not videodb.delete_record(record_id):
        return jsonify({"error": "record not found"}), 404
    return jsonify({"message": "record deleted"})


@app.get("/api/admin/export")
def admin_export():
    fmt = request.args.get("format", "json").lower()
    tag = request.args.get("tag", "").strip()
    search = request.args.get("search", "").strip()

    records = videodb.export_records(tag=tag, search=search)

    for r in records:
        if isinstance(r.get("tags"), str):
            try:
                r["tags"] = json.loads(r["tags"])
            except (json.JSONDecodeError, TypeError):
                r["tags"] = []

    if fmt == "csv":
        output = io.StringIO()
        fieldnames = [
            "id", "url", "platform", "title", "author", "duration",
            "cover_url", "tags", "job_id", "status", "error",
            "created_at", "updated_at",
        ]
        writer = csv.DictWriter(output, fieldnames=fieldnames)
        writer.writeheader()
        for r in records:
            row = dict(r)
            row["tags"] = ",".join(row.get("tags", []))
            writer.writerow(row)

        return Response(
            output.getvalue(),
            mimetype="text/csv",
            headers={"Content-Disposition": "attachment; filename=video_records.csv"},
        )

    return Response(
        json.dumps(records, ensure_ascii=False, indent=2),
        mimetype="application/json",
        headers={"Content-Disposition": "attachment; filename=video_records.json"},
    )


def parse_args():
    parser = argparse.ArgumentParser(description="Web UI for video downloader")
    parser.add_argument("--host", default="127.0.0.1", help="Host to bind")
    parser.add_argument("--port", type=int, default=8000, help="Port to bind")
    parser.add_argument("--debug", action="store_true", help="Enable Flask debug mode")
    return parser.parse_args()


if __name__ == "__main__":
    WEB_DOWNLOAD_DIR.mkdir(parents=True, exist_ok=True)
    videodb.init_db()

    # 启动下载文件清理线程
    cleanup_thread = threading.Thread(target=_cleanup_old_downloads, daemon=True)
    cleanup_thread.start()

    args = parse_args()
    app.run(host=args.host, port=args.port, debug=args.debug)
