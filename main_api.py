#!/usr/bin/env python3
"""
Video Download API Entry Point
支持 JSON 输出格式，供 Go Worker 调用
"""

import sys
import json
import os
import argparse
import yt_dlp
from pathlib import Path

from input_parser import normalize_user_input_to_url


COOKIE_FILE_PATH = Path(__file__).resolve().parent / "cookies.txt"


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

        if not data:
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
        # 如果专用解析器失败，回退到 yt-dlp
        print(f"Douyin parser failed: {e}, falling back to yt-dlp", file=sys.stderr)
        return handle_ytdlp_download(url, output_dir)


def handle_ytdlp_download(url: str, output_dir: str) -> dict:
    """使用 yt-dlp 下载"""
    ydl_opts = {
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

    if COOKIE_FILE_PATH.exists() and COOKIE_FILE_PATH.is_file():
        ydl_opts['cookiefile'] = str(COOKIE_FILE_PATH)

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info_dict = ydl.extract_info(url, download=True)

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
            info = handle_ytdlp_download(normalized_url, args.output_dir)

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
