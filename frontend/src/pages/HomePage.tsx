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

/* SVG 图标 — 避免使用 emoji */
function PlayIcon() {
  return (
    <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <polygon points="5 3 19 12 5 21 5 3" />
    </svg>
  );
}

function DownloadArrowIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function UploadIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function TerminalIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="4 17 10 11 4 5" />
      <line x1="12" y1="19" x2="20" y2="19" />
    </svg>
  );
}

function InfoIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}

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
          setProgress(data.progress || { stage: "queued", status_text: "任务排队中" });
          setFallbackStatus(data.status);
          pollingRef.current = setTimeout(() => pollJob(id), 800);
          return;
        }

        if (data.status === "running") {
          setStatusMsg(`任务 ${id} 下载中...`);
          setStatusType("");
          setProgress(data.progress || { stage: "running", status_text: "下载中..." });
          setFallbackStatus(data.status);
          pollingRef.current = setTimeout(() => pollJob(id), 800);
          return;
        }

        if (data.status === "success") {
          setStatusMsg("下载成功");
          setStatusType("success");
          setProgress(data.progress || { stage: "success", status_text: "下载成功", percent: 100 });
          setFallbackStatus(data.status);
          if (data.result?.metadata) setMetadata(data.result.metadata);
          if (data.result?.files) setFiles(data.result.files);
          setJobId(data.job_id || "");
          setLoading(false);
          return;
        }

        setStatusMsg(`下载失败：${data.error || "未知错误"}`);
        setStatusType("error");
        setProgress(data.progress || { stage: "error", status_text: data.error || "下载失败" });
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
    if (!trimmed) { setStatusMsg("请先输入链接"); setStatusType("error"); return; }
    setLoading(true);
    setStatusMsg("正在创建下载任务...");
    setStatusType("");
    try {
      const data = await createDownload(trimmed);
      setStatusMsg(`任务已创建：${data.job_id}`);
      setProgress({ stage: "queued", status_text: "任务已创建，排队中", downloaded_bytes: 0, total_bytes: null, percent: 0 });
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
      if (!data.exists) { setCookieText("cookies 状态：未上传"); setCookieType(""); return; }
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

  const cookieDotCls =
    cookieType === "success" ? "bg-emerald-400 shadow-[0_0_8px_#34d399]"
    : cookieType === "error"  ? "bg-red-400 shadow-[0_0_8px_#f87171]"
    : "bg-dim/50";

  const cookieTextCls =
    cookieType === "success" ? "text-emerald-400"
    : cookieType === "error"  ? "text-red-400"
    : "text-dim";

  const statusPrefixCls =
    statusType === "success" ? "text-emerald-400"
    : statusType === "error"  ? "text-red-400"
    : "text-cyan/40";

  const statusTextCls =
    statusType === "success" ? "text-emerald-400"
    : statusType === "error"  ? "text-red-400"
    : "text-dim";

  return (
    <Layout>
      {/* ── hero header ── */}
      <header className="text-center mb-10 animate-fade-in-up">
        <div className="inline-flex items-center gap-3.5 mb-4">
          {/* logo with glow pulse */}
          <div className="relative group">
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-br from-cyan to-aurora-indigo blur-xl opacity-40 group-hover:opacity-60 transition-opacity animate-glow-pulse" />
            <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan via-aurora-blue to-aurora-indigo flex items-center justify-center shadow-lg">
              <PlayIcon />
            </div>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold aurora-text tracking-tight">
            Link2Video
          </h1>
        </div>
        <p className="text-slate-400/80 text-sm leading-relaxed max-w-[520px] mx-auto">
          输入视频链接或完整分享文案，系统自动提取链接并下载
          <br className="hidden sm:block" />
          完成后可直接获取文件
        </p>
      </header>

      {/* ── main card ── */}
      <section className="glass-card relative">
        <div className="scan-line" />

        {/* terminal label */}
        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[1.5px] text-cyan/80 mb-5 font-mono">
          <TerminalIcon />
          <span className="w-1.5 h-1.5 rounded-full bg-cyan shadow-[0_0_8px_#22d3ee] animate-pulse-dot" />
          Download Terminal
        </div>

        {/* input row */}
        <div className="flex gap-3 flex-wrap">
          <div className="flex-1 min-w-[260px]">
            <input
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleStart(); }}
              placeholder="粘贴视频链接或分享文案 ..."
              spellCheck={false}
              className="input-glow"
            />
          </div>
          <button
            onClick={handleStart}
            disabled={loading}
            className="btn-primary inline-flex items-center gap-2"
          >
            <DownloadArrowIcon className="w-4 h-4" />
            开始下载
          </button>
        </div>

        {/* cookie section */}
        <div className="flex items-center gap-3 flex-wrap mt-4 pt-4 border-t border-white/[0.04]">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={cookieLoading}
            className="btn-ghost inline-flex items-center gap-1.5"
          >
            <UploadIcon className="w-3.5 h-3.5" />
            导入 Cookies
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
          <div className={`text-xs font-mono ${cookieTextCls} flex items-center gap-1.5`}>
            <span className={`w-[5px] h-[5px] rounded-full shrink-0 transition-all ${cookieDotCls}`} />
            {cookieText}
          </div>
        </div>

        {/* help tip */}
        <div className="flex items-start gap-2 text-xs text-dim/80 mt-3 px-3.5 py-2.5 rounded-lg bg-white/[0.02] border-l-2 border-cyan/10">
          <InfoIcon className="w-3.5 h-3.5 shrink-0 mt-0.5 text-cyan/40" />
          <span>支持抖音 / B站 / YouTube 等主流平台，抖音解析依赖 Playwright 浏览器内核。</span>
        </div>

        {/* status */}
        <div className={`mt-4 text-[13px] font-mono ${statusTextCls} flex items-center gap-2`}>
          <span className={`${statusPrefixCls} select-none`}>&gt;_</span>
          {statusMsg}
          {loading && (
            <span className="inline-block w-3 h-3 border-2 border-cyan/20 border-t-cyan rounded-full animate-spin ml-1" />
          )}
        </div>

        {/* progress */}
        <ProgressBar progress={progress} fallbackStatus={fallbackStatus} />

        {/* meta */}
        {metadata && (
          <div className="mt-3 text-[13px] text-slate-400 flex gap-5 flex-wrap px-4 py-3 bg-white/[0.02] rounded-xl border border-white/[0.04]">
            {metadata.title && (
              <span className="flex items-center gap-2">
                <span className="w-1 h-1 rounded-full bg-aurora-violet" />
                {metadata.title}
              </span>
            )}
            {metadata.author && (
              <span className="flex items-center gap-2">
                <span className="w-1 h-1 rounded-full bg-aurora-blue" />
                {metadata.author}
              </span>
            )}
            {metadata.duration && (
              <span className="flex items-center gap-2">
                <span className="w-1 h-1 rounded-full bg-aurora-cyan" />
                {metadata.duration}s
              </span>
            )}
          </div>
        )}

        {/* files */}
        {files.length > 0 && <FileList files={files} jobId={jobId} />}
      </section>

      {/* ── footer ── */}
      <footer className="text-center mt-12 text-xs text-dim/60 font-mono">
        <a href="/admin" className="text-dim/60 hover:text-cyan transition-colors duration-300 cursor-pointer">
          Admin Panel
        </a>
        {" "}&middot;{" "}
        <span className="aurora-text font-semibold">Link2Video</span>
      </footer>
    </Layout>
  );
}
