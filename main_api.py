#!/usr/bin/env python3
"""
Video Download API Entry Point
支持 JSON 输出格式，供 Go Worker 调用
"""

import sys
import json
import os
import argparse
import re
import yt_dlp
import requests
from pathlib import Path

from input_parser import normalize_user_input_to_url


COOKIE_FILE_PATH = Path(__file__).resolve().parent / "cookies.txt"
DOUYIN_COOKIE_BROWSER_CANDIDATES = ("chrome", "edge", "firefox", "chromium", "brave")
DOUYIN_MOBILE_UA = (
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) "
    "AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
)


def get_site(url: str) -> str:
    """根据链接判断所属平台"""
    url_lower = url.lower()
    if "douyin.com" in url_lower:
        return "douyin"
    if "bilibili.com" in url_lower or "b23.tv" in url_lower:
        return "bilibili"
    if "youtube.com" in url_lower or "youtu.be" in url_lower:
        return "youtube"
    return "generic"


def scan_downloaded_files(directory: str) -> list:
    """扫描下载目录中的文件"""
    files = []
    for path in Path(directory).iterdir():
        if path.is_file() and path.name != "result.json":
            ext = path.suffix.lower()
            if ext in [".mp4", ".webm", ".mkv", ".flv"]:
                file_type = "video"
            elif ext in [".mp3", ".m4a", ".aac", ".wav"]:
                file_type = "audio"
            elif ext in [".jpg", ".jpeg", ".png", ".webp"]:
                file_type = "cover"
            elif ext in [".srt", ".vtt", ".ass"]:
                file_type = "subtitle"
            else:
                continue

            files.append({
                "type": file_type,
                "path": path.name,
                "size": path.stat().st_size
            })
    return files


def _extract_douyin_video_id(text: str) -> str | None:
    """从 URL/文本中提取抖音视频ID"""
    if not text:
        return None

    patterns = [
        r"/video/(\d{8,})",
        r"/share/video/(\d{8,})",
        r"[?&](?:aweme_id|item_ids|modal_id)=(\d{8,})",
    ]
    for pattern in patterns:
        match = re.search(pattern, text)
        if match:
            return match.group(1)

    return None


def _resolve_douyin_video_id(url: str) -> str | None:
    """解析短链并获取抖音视频ID"""
    video_id = _extract_douyin_video_id(url)
    if video_id:
        return video_id

    try:
        response = requests.get(
            url,
            timeout=20,
            allow_redirects=True,
            headers={"User-Agent": DOUYIN_MOBILE_UA},
        )
        video_id = _extract_douyin_video_id(response.url)
        if video_id:
            return video_id

        return _extract_douyin_video_id(response.text)
    except Exception:
        return None


def _extract_json_object_after_marker(content: str, marker: str) -> dict | None:
    """在大段 HTML/JS 中提取 marker 后面的 JSON 对象"""
    marker_index = content.find(marker)
    if marker_index < 0:
        return None

    start = content.find("{", marker_index)
    if start < 0:
        return None

    depth = 0
    in_string = False
    escape = False

    for idx, char in enumerate(content[start:], start=start):
        if in_string:
            if escape:
                escape = False
            elif char == "\\":
                escape = True
            elif char == '"':
                in_string = False
            continue

        if char == '"':
            in_string = True
            continue

        if char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                try:
                    return json.loads(content[start:idx + 1])
                except json.JSONDecodeError:
                    return None

    return None


def _sanitize_filename(name: str) -> str:
    """清洗文件名，避免非法字符"""
    cleaned = re.sub(r'[\\/:*?"<>|\r\n]+', "_", name).strip(" .")
    return cleaned or "douyin_video"


def _next_available_path(path: Path) -> Path:
    """如果文件已存在，生成不冲突的路径"""
    if not path.exists():
        return path

    stem = path.stem
    suffix = path.suffix
    parent = path.parent

    for index in range(1, 1000):
        candidate = parent / f"{stem}_{index}{suffix}"
        if not candidate.exists():
            return candidate

    raise Exception("Too many duplicated output filenames")


def _rewrite_playwm_to_play(url: str) -> str:
    """将 playwm 链接重写为 play 链接（优先无水印）"""
    rewritten = url.replace("/playwm/", "/play/", 1)
    rewritten = rewritten.replace("playwm/?", "play/?", 1)
    return rewritten


def _collect_douyin_video_urls(video_data: dict) -> list[str]:
    """收集候选视频直链"""
    candidates = []

    play_addr_urls = (video_data.get("play_addr") or {}).get("url_list") or []
    for media_url in play_addr_urls:
        if isinstance(media_url, str) and media_url.startswith("http"):
            candidates.append(media_url)

    bit_rate_list = video_data.get("bit_rate") or []
    if isinstance(bit_rate_list, list):
        for bit_rate_item in bit_rate_list:
            bit_rate_urls = (bit_rate_item.get("play_addr") or {}).get("url_list") or []
            for media_url in bit_rate_urls:
                if isinstance(media_url, str) and media_url.startswith("http"):
                    candidates.append(media_url)

    ordered = []
    seen = set()
    for media_url in candidates:
        preferred_url = _rewrite_playwm_to_play(media_url)
        for candidate in (preferred_url, media_url):
            if candidate not in seen:
                ordered.append(candidate)
                seen.add(candidate)

    return ordered


def _download_douyin_video_from_urls(video_urls: list[str], output_path: Path) -> None:
    """尝试多个候选视频URL并下载"""
    last_error = "unknown"
    headers = {
        "User-Agent": "Mozilla/5.0",
        "Referer": "https://www.iesdouyin.com/",
    }

    for media_url in video_urls:
        try:
            with requests.get(media_url, headers=headers, stream=True, timeout=60, allow_redirects=True) as resp:
                content_type = (resp.headers.get("content-type") or "").lower()
                if resp.status_code != 200:
                    last_error = f"HTTP {resp.status_code}"
                    continue
                if content_type.startswith("text/html"):
                    last_error = f"Unexpected content type: {content_type}"
                    continue

                with output_path.open("wb") as file_obj:
                    for chunk in resp.iter_content(chunk_size=1024 * 256):
                        if chunk:
                            file_obj.write(chunk)

                if output_path.exists() and output_path.stat().st_size > 0:
                    return

                last_error = "Empty file downloaded"
        except Exception as download_error:
            last_error = str(download_error)

    raise Exception(f"Failed to download video from all candidate URLs: {last_error}")


def handle_douyin_mobile_share_download(url: str, output_dir: str) -> dict:
    """通过 iesdouyin 移动页提取视频信息并下载"""
    video_id = _resolve_douyin_video_id(url)
    if not video_id:
        raise Exception("Failed to resolve Douyin video id from URL")

    share_url = f"https://www.iesdouyin.com/share/video/{video_id}/"
    response = requests.get(
        share_url,
        timeout=30,
        allow_redirects=True,
        headers={"User-Agent": DOUYIN_MOBILE_UA},
    )
    response.raise_for_status()

    video_info_res = _extract_json_object_after_marker(response.text, '"videoInfoRes":')
    if not video_info_res:
        raise Exception("Failed to parse videoInfoRes from Douyin mobile share page")

    item_list = video_info_res.get("item_list") or []
    if not item_list or not isinstance(item_list[0], dict):
        raise Exception("No downloadable item found in Douyin mobile share data")

    item = item_list[0]
    video_data = item.get("video") or {}
    video_urls = _collect_douyin_video_urls(video_data)
    if not video_urls:
        raise Exception("No candidate video URL found in Douyin mobile share data")

    title = (item.get("desc") or "").strip()
    safe_title = _sanitize_filename(title or f"douyin_{video_id}")
    output_path = _next_available_path(Path(output_dir) / f"{safe_title[:80]}_{video_id}.mp4")

    _download_douyin_video_from_urls(video_urls, output_path)

    cover_url = ((video_data.get("cover") or {}).get("url_list") or [""])[0]
    return {
        "title": title,
        "author": (item.get("author") or {}).get("nickname", ""),
        "duration": video_data.get("duration", 0),
        "cover_url": cover_url,
        "files": scan_downloaded_files(output_dir),
    }


def handle_douyin_download(url: str, output_dir: str) -> dict:
    """处理抖音下载（尝试使用专用解析器）"""
    try:
        from process.douyin import handle_aweme_download
        from process.result import Result
        import asyncio
        from process.douyin_downloader_playwright_v6 import get_aweme_detail

        # 获取视频信息
        aweme_data = asyncio.run(get_aweme_detail(url))

        result_obj = Result()
        result_obj.dataConvert(0, result_obj.awemeDict, aweme_data)
        data = result_obj.awemeDict

        if not data or not data.get("video", {}).get("play_addr", {}).get("url_list"):
            raise Exception("Failed to get video info from Douyin")

        # 下载视频
        from process.download import Download
        dl = Download(
            thread=1,
            music=True,
            cover=True,
            avatar=False,
            resjson=False,
            folderstyle=False
        )
        dl.userDownload(awemeList=[data], savePath=output_dir)

        return {
            "title": data.get("desc", ""),
            "author": data.get("author", {}).get("nickname", ""),
            "duration": data.get("video", {}).get("duration", 0),
            "cover_url": data.get("video", {}).get("cover", {}).get("url_list", [""])[0],
            "files": scan_downloaded_files(output_dir)
        }
    except Exception as e:
        print(f"Douyin parser failed: {e}, trying mobile-share parser", file=sys.stderr)
        try:
            return handle_douyin_mobile_share_download(url, output_dir)
        except Exception as mobile_err:
            # 如果移动页解析也失败，再回退到 yt-dlp
            print(
                f"Douyin mobile-share parser failed: {mobile_err}, falling back to yt-dlp",
                file=sys.stderr,
            )
            return handle_ytdlp_download(url, output_dir, platform="douyin")


def _build_ytdlp_options(output_dir: str) -> dict:
    """构建 yt-dlp 基础参数"""
    return {
        'outtmpl': os.path.join(output_dir, '%(title).100s.%(ext)s'),
        'quiet': True,
        'no_warnings': True,
        'extract_flat': False,
        'restrictfilenames': True,  # 安全：限制文件名字符
        'merge_output_format': 'mp4',
        'writethumbnail': True,
        'postprocessors': [{
            'key': 'FFmpegThumbnailsConvertor',
            'format': 'jpg',
        }],
    }


def _extract_with_ytdlp(url: str, ydl_opts: dict) -> dict:
    """执行 yt-dlp 下载并返回信息字典"""
    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        return ydl.extract_info(url, download=True)


def _is_douyin_fresh_cookie_error(exc: Exception) -> bool:
    """判断是否为 Douyin 的 fresh cookies 错误"""
    msg = str(exc).lower()
    return "douyin" in msg and "fresh cookies" in msg


def _retry_douyin_with_browser_cookies(url: str, ydl_opts: dict) -> dict:
    """当 cookies.txt 失效时，尝试从浏览器直接读取最新 cookies 重试"""
    attempt_errors = []

    for browser in DOUYIN_COOKIE_BROWSER_CANDIDATES:
        retry_opts = dict(ydl_opts)
        # 避免旧 cookie 覆盖浏览器新 cookie
        retry_opts.pop('cookiefile', None)
        retry_opts['cookiesfrombrowser'] = (browser, None, None, None)

        try:
            return _extract_with_ytdlp(url, retry_opts)
        except Exception as retry_error:
            attempt_errors.append((browser, str(retry_error)))

    short_errors = []
    for browser, err in attempt_errors:
        short_errors.append(f"{browser}: {err.splitlines()[0][:180]}")

    raise Exception(
        "Douyin requires fresh cookies. "
        "Tried reading cookies from local browsers (chrome/edge/firefox/chromium/brave) but all failed. "
        "Please open the target Douyin video in browser and re-upload a freshly exported cookies.txt. "
        f"Retry details: {' | '.join(short_errors)}"
    )


def handle_ytdlp_download(url: str, output_dir: str, platform: str = "generic") -> dict:
    """使用 yt-dlp 下载"""
    ydl_opts = _build_ytdlp_options(output_dir)

    if COOKIE_FILE_PATH.exists() and COOKIE_FILE_PATH.is_file():
        ydl_opts['cookiefile'] = str(COOKIE_FILE_PATH)

    try:
        info_dict = _extract_with_ytdlp(url, ydl_opts)
    except Exception as err:
        if platform == "douyin" and _is_douyin_fresh_cookie_error(err):
            info_dict = _retry_douyin_with_browser_cookies(url, ydl_opts)
        else:
            raise

    return {
        "title": info_dict.get("title", ""),
        "author": info_dict.get("uploader", ""),
        "duration": info_dict.get("duration", 0),
        "cover_url": info_dict.get("thumbnail", ""),
        "files": scan_downloaded_files(output_dir)
    }


def main():
    parser = argparse.ArgumentParser(description='Video Download API')
    parser.add_argument('url', help='Video URL or share text to download')
    parser.add_argument('--output-dir', required=True, help='Output directory')
    parser.add_argument('--output-json', required=True, help='Output JSON file path')
    parser.add_argument('--action', default='download', choices=['parse', 'download'])
    args = parser.parse_args()

    normalized_url = normalize_user_input_to_url(args.url)
    if not normalized_url:
        result = {
            "url": args.url,
            "platform": "unknown",
            "status": "error",
            "error": "No valid URL found in input text",
            "metadata": {},
            "files": []
        }
        with open(args.output_json, 'w', encoding='utf-8') as f:
            json.dump(result, f, ensure_ascii=False, indent=2)
        print(json.dumps(result, ensure_ascii=False))
        sys.exit(1)

    result = {
        "url": normalized_url,
        "platform": get_site(normalized_url),
        "status": "success",
        "error": None,
        "metadata": {},
        "files": []
    }

    try:
        os.makedirs(args.output_dir, exist_ok=True)

        platform = get_site(normalized_url)

        if platform == "douyin":
            info = handle_douyin_download(normalized_url, args.output_dir)
        else:
            info = handle_ytdlp_download(normalized_url, args.output_dir, platform=platform)

        result["metadata"] = {
            "title": info.get("title"),
            "author": info.get("author"),
            "duration": info.get("duration"),
            "cover": info.get("cover_url")
        }
        result["files"] = info.get("files", [])

    except Exception as e:
        result["status"] = "error"
        result["error"] = str(e)
        print(f"Error: {e}", file=sys.stderr)

    # 输出 JSON 到文件
    with open(args.output_json, 'w', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)

    # 同时输出到 stdout（供调试）
    print(json.dumps(result, ensure_ascii=False))

    # 根据状态设置退出码
    sys.exit(0 if result["status"] == "success" else 1)


if __name__ == "__main__":
    main()
