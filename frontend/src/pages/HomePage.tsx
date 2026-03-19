import { useState, useRef, useCallback, useEffect } from "react";
import Layout from "../components/Layout";
import ProgressBar from "../components/ProgressBar";
import FileList from "../components/FileList";
import {
  createDownload,
  getJob,
  getCookieStatus,
  uploadCookies,
  type ProgressData,
  type MetadataInfo,
  type FileInfo,
} from "../lib/api";
import { formatChinaTime } from "../lib/utils";

export default function HomePage() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState("等待输入链接");
  const [statusType, setStatusType] = useState<"" | "success" | "error">("");
  const [progress, setProgress] = useState<ProgressData | null>(null);
  const [fallbackStatus, setFallbackStatus] = useState("");
  const [metadata, setMetadata] = useState<MetadataInfo | null>(null);
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [jobId, setJobId] = useState("");
  const [cookieText, setCookieText] = useState("cookies 状态：未检测");
  const [cookieType, setCookieType] = useState<"" | "success" | "error">("");
  const [cookieLoading, setCookieLoading] = useState(false);

  const pollingRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearTimeout(pollingRef.current);
      pollingRef.current = null;
    }
  }, []);

  const clearResult = useCallback(() => {
    setMetadata(null);
    setFiles([]);
    setJobId("");
    setProgress(null);
    setFallbackStatus("");
  }, []);

  const pollJob = useCallback(
    async (id: string) => {
      try {
        const data = await getJob(id);

        if (data.status === "queued") {
          setStatusMsg(`任务 ${id} 已创建，排队中...`);
          setStatusType("");
          setProgress(
            data.progress || { stage: "queued", status_text: "任务排队中" },
          );
          setFallbackStatus(data.status);
          pollingRef.current = setTimeout(() => pollJob(id), 800);
          return;
        }

        if (data.status === "running") {
          setStatusMsg(`任务 ${id} 下载中...`);
          setStatusType("");
          setProgress(
            data.progress || { stage: "running", status_text: "下载中..." },
          );
          setFallbackStatus(data.status);
          pollingRef.current = setTimeout(() => pollJob(id), 800);
          return;
        }

        if (data.status === "success") {
          setStatusMsg("下载成功");
          setStatusType("success");
          setProgress(
            data.progress || {
              stage: "success",
              status_text: "下载成功",
              percent: 100,
            },
          );
          setFallbackStatus(data.status);
          if (data.result?.metadata) setMetadata(data.result.metadata);
          if (data.result?.files) setFiles(data.result.files);
          setJobId(data.job_id || "");
          setLoading(false);
          return;
        }

        // error
        setStatusMsg(`下载失败：${data.error || "未知错误"}`);
        setStatusType("error");
        setProgress(
          data.progress || {
            stage: "error",
            status_text: data.error || "下载失败",
          },
        );
        setFallbackStatus(data.status);
        if (data.result?.metadata) setMetadata(data.result.metadata);
        if (data.result?.files) setFiles(data.result.files);
        setJobId(data.job_id || "");
        setLoading(false);
      } catch (err) {
        setStatusMsg(`请求异常：${(err as Error).message}`);
        setStatusType("error");
        setLoading(false);
      }
    },
    [],
  );

  const handleStart = useCallback(async () => {
    const trimmed = url.trim();
    clearResult();
    stopPolling();

    if (!trimmed) {
      setStatusMsg("请先输入链接");
      setStatusType("error");
      return;
    }

    setLoading(true);
    setStatusMsg("正在创建下载任务...");
    setStatusType("");

    try {
      const data = await createDownload(trimmed);
      setStatusMsg(`任务已创建：${data.job_id}`);
      setProgress({
        stage: "queued",
        status_text: "任务已创建，排队中",
        downloaded_bytes: 0,
        total_bytes: null,
        percent: 0,
      });
      setFallbackStatus("queued");
      pollJob(data.job_id);
    } catch (err) {
      setStatusMsg(`创建失败：${(err as Error).message}`);
      setStatusType("error");
      setLoading(false);
    }
  }, [url, clearResult, stopPolling, pollJob]);

  const refreshCookieStatus = useCallback(async () => {
    try {
      const data = await getCookieStatus();
      if (!data.exists) {
        setCookieText("cookies 状态：未上传");
        setCookieType("");
        return;
      }
      const kb = ((data.size || 0) / 1024).toFixed(1);
      const updatedAt = formatChinaTime(data.updated_at || "");
      setCookieText(`cookies 已就绪（${kb} KB，更新于 ${updatedAt}）`);
      setCookieType("success");
    } catch (err) {
      setCookieText(`cookies 状态读取异常：${(err as Error).message}`);
      setCookieType("error");
    }
  }, []);

  const handleCookieUpload = useCallback(
    async (file: File) => {
      setCookieLoading(true);
      setCookieText("正在上传 cookies.txt ...");
      setCookieType("");
      try {
        await uploadCookies(file);
        setCookieText("cookies 上传成功");
        setCookieType("success");
        await refreshCookieStatus();
      } catch (err) {
        setCookieText(`上传失败：${(err as Error).message}`);
        setCookieType("error");
      } finally {
        setCookieLoading(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    },
    [refreshCookieStatus],
  );

  useEffect(() => {
    refreshCookieStatus();
    return stopPolling;
  }, [refreshCookieStatus, stopPolling]);

  const cookieDotColor =
    cookieType === "success"
      ? "bg-emerald-400 shadow-[0_0_6px_#34d399]"
      : cookieType === "error"
        ? "bg-red-400 shadow-[0_0_6px_#f87171]"
        : "bg-dim";

  const cookieTextColor =
    cookieType === "success"
      ? "text-emerald-400"
      : cookieType === "error"
        ? "text-red-400"
        : "text-dim";

  const statusPrefixColor =
    statusType === "success"
      ? "text-emerald-400"
      : statusType === "error"
        ? "text-red-400"
        : "text-cyan/50";

  const statusTextColor =
    statusType === "success"
      ? "text-emerald-400"
      : statusType === "error"
        ? "text-red-400"
        : "text-dim";

  return (
    <Layout>
      {/* header */}
      <header className="text-center mb-8">
        <div className="inline-flex items-center gap-3 mb-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan to-blue-500 flex items-center justify-center shadow-[0_0_24px_rgba(34,211,238,0.3)]">
            <svg
              className="w-6 h-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="white"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polygon points="5 3 19 12 5 21 5 3" />
            </svg>
          </div>
          <span className="text-[28px] font-bold bg-gradient-to-r from-cyan via-blue-500 to-violet-400 bg-clip-text text-transparent tracking-tight">
            Link2Video
          </span>
        </div>
        <p className="text-slate-400 text-sm leading-relaxed max-w-[600px] mx-auto">
          输入视频链接或完整分享文案，系统自动提取链接并下载，完成后可直接获取文件。
        </p>
      </header>

      {/* main card */}
      <section className="glass-card relative">
        {/* scan line */}
        <div className="scan-line" />

        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[1.5px] text-cyan mb-4 font-mono">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan shadow-[0_0_8px_#22d3ee] animate-pulse-dot" />
          Download Terminal
        </div>

        {/* input */}
        <div className="flex gap-2.5 flex-wrap">
          <div className="flex-1 min-w-[260px]">
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleStart();
              }}
              placeholder="粘贴视频链接或分享文案 ..."
              spellCheck={false}
              className="w-full bg-slate-950/60 border border-neon/10 rounded-xl px-4 py-3.5 text-sm text-slate-200 outline-none transition-all placeholder:text-dim focus:border-cyan focus:shadow-[0_0_0_3px_rgba(34,211,238,0.1),0_0_20px_rgba(34,211,238,0.05)] focus:bg-slate-950/80"
            />
          </div>
          <button
            onClick={handleStart}
            disabled={loading}
            className="btn-primary"
          >
            &#9655; 开始下载
          </button>
        </div>

        {/* cookie */}
        <div className="flex items-center gap-3 flex-wrap mt-3.5 pt-3.5 border-t border-neon/5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={cookieLoading}
            className="border border-neon/10 rounded-lg bg-slate-800/50 text-slate-400 px-4 py-2.5 text-[13px] font-semibold cursor-pointer transition-all hover:border-neon/25 hover:bg-slate-800/80 hover:text-slate-200 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            &#8593; 导入 Cookies
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,text/plain"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleCookieUpload(file);
            }}
          />
          <div
            className={`text-xs font-mono ${cookieTextColor} flex items-center gap-1.5`}
          >
            <span
              className={`w-[5px] h-[5px] rounded-full shrink-0 ${cookieDotColor}`}
            />
            {cookieText}
          </div>
        </div>

        {/* help */}
        <div className="text-xs text-dim mt-3 px-3 py-2 bg-neon/[0.03] rounded-lg border-l-2 border-neon/15">
          支持抖音 / B站 / YouTube 等主流平台，抖音解析依赖 Playwright
          浏览器内核。
        </div>

        {/* status */}
        <div
          className={`mt-4 text-[13px] font-mono ${statusTextColor} flex items-center gap-2`}
        >
          <span className={statusPrefixColor}>&gt;</span>
          {statusMsg}
        </div>

        {/* progress */}
        <ProgressBar progress={progress} fallbackStatus={fallbackStatus} />

        {/* meta */}
        {metadata && (
          <div className="mt-3 text-[13px] text-slate-400 flex gap-5 flex-wrap px-3.5 py-3 bg-slate-950/30 rounded-lg border border-neon/10">
            {metadata.title && (
              <span className="flex items-center gap-1.5 before:content-[''] before:w-1 before:h-1 before:rounded-full before:bg-violet-400">
                {metadata.title}
              </span>
            )}
            {metadata.author && (
              <span className="flex items-center gap-1.5 before:content-[''] before:w-1 before:h-1 before:rounded-full before:bg-violet-400">
                {metadata.author}
              </span>
            )}
            {metadata.duration && (
              <span className="flex items-center gap-1.5 before:content-[''] before:w-1 before:h-1 before:rounded-full before:bg-violet-400">
                {metadata.duration}s
              </span>
            )}
          </div>
        )}

        {/* files */}
        {files.length > 0 && <FileList files={files} jobId={jobId} />}
      </section>

      {/* footer */}
      <footer className="text-center mt-10 text-xs text-dim font-mono">
        <a
          href="/admin"
          className="text-dim hover:text-cyan transition-colors"
        >
          Admin Panel
        </a>{" "}
        &middot; Link2Video
      </footer>
    </Layout>
  );
}
