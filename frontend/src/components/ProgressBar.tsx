import { formatBytes, formatSpeed, formatDuration } from "../lib/utils";
import type { ProgressData } from "../lib/api";

interface Props {
  progress: ProgressData | null;
  fallbackStatus?: string;
}

export default function ProgressBar({ progress, fallbackStatus }: Props) {
  if (!progress && !fallbackStatus) return null;

  const stage = progress?.stage || fallbackStatus || "running";
  const statusMessage =
    progress?.status_text ||
    (stage === "queued"
      ? "任务排队中"
      : stage === "finalizing"
        ? "下载完成，正在整理文件"
        : stage === "success"
          ? "下载成功"
          : stage === "error"
            ? "下载失败"
            : "下载中...");

  const downloadedBytes = Number(progress?.downloaded_bytes || 0);
  const totalBytesRaw = progress?.total_bytes;
  const totalBytes = Number(totalBytesRaw);
  const hasTotal = Number.isFinite(totalBytes) && totalBytes > 0;

  let percent = Number(progress?.percent);
  if ((!Number.isFinite(percent) || percent < 0) && hasTotal) {
    percent = (downloadedBytes * 100) / totalBytes;
  }
  const hasPercent = Number.isFinite(percent) && percent >= 0;
  const normalized = hasPercent ? Math.max(0, Math.min(100, percent)) : null;

  let barWidth: string;
  let percentText: string;
  let indeterminate = false;

  if (stage === "success") {
    barWidth = "100%";
    percentText = "100%";
  } else if (stage === "error") {
    barWidth = hasPercent ? `${normalized}%` : "100%";
    percentText = hasPercent ? `${normalized!.toFixed(1)}%` : "失败";
  } else if (hasPercent) {
    barWidth = `${normalized}%`;
    percentText = `${normalized!.toFixed(1)}%`;
  } else {
    barWidth = "35%";
    percentText = "计算中";
    indeterminate = true;
  }

  const isSuccess = stage === "success";
  const isError = stage === "error";

  const details: string[] = [];
  if (hasTotal) {
    details.push(`${formatBytes(downloadedBytes)} / ${formatBytes(totalBytes)}`);
  } else if (downloadedBytes > 0) {
    details.push(`已下载 ${formatBytes(downloadedBytes)}`);
  }
  const speedText = formatSpeed(progress?.speed_bps ?? 0);
  if (speedText !== "-") details.push(`速度 ${speedText}`);
  const etaText = formatDuration(progress?.eta_seconds ?? 0);
  if (etaText !== "-") details.push(`剩余 ${etaText}`);
  if (progress?.file_name) details.push(`文件 ${progress.file_name}`);

  const barGradient = isSuccess
    ? "from-emerald-400 to-cyan"
    : isError
      ? "from-red-400 to-rose-600"
      : "from-cyan via-aurora-blue to-aurora-indigo";

  const glowColor = isSuccess
    ? "rgba(52, 211, 153, 0.4)"
    : isError
      ? "rgba(248, 113, 113, 0.3)"
      : "rgba(34, 211, 238, 0.4)";

  return (
    <div className="mt-4 border border-white/[0.05] rounded-xl p-4 bg-white/[0.02] relative overflow-hidden animate-fade-in-up">
      {/* top accent line */}
      <div
        className={`absolute top-0 left-0 right-0 h-px opacity-50 ${
          isSuccess
            ? "bg-gradient-to-r from-transparent via-emerald-400 to-transparent"
            : isError
              ? "bg-gradient-to-r from-transparent via-red-400 to-transparent"
              : "bg-gradient-to-r from-transparent via-cyan to-transparent"
        }`}
      />

      {/* header */}
      <div className="flex justify-between items-center gap-2 text-sm text-slate-400 mb-3">
        <span className="flex items-center gap-2">
          {!isSuccess && !isError && (
            <span className="inline-block w-2.5 h-2.5 border-[1.5px] border-cyan/30 border-t-cyan rounded-full animate-spin" />
          )}
          {isSuccess && (
            <svg className="w-4 h-4 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          )}
          {isError && (
            <svg className="w-4 h-4 text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          )}
          {statusMessage}
        </span>
        <span className={`font-mono font-semibold text-sm min-w-[56px] text-right ${
          isSuccess ? "text-emerald-400" : isError ? "text-red-400" : "text-cyan"
        }`}>
          {percentText}
        </span>
      </div>

      {/* track */}
      <div className="w-full h-2 rounded-full bg-white/[0.04] overflow-hidden relative">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${barGradient} transition-[width] duration-300 relative ${
            indeterminate ? "animate-progress-ind" : ""
          }`}
          style={{
            width: indeterminate ? undefined : barWidth,
            boxShadow: `0 0 16px ${glowColor}`,
          }}
        >
          {/* shimmer highlight on the bar */}
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent rounded-full animate-shimmer" style={{ backgroundSize: "200% 100%" }} />
        </div>
      </div>

      {/* details */}
      <div className="mt-3 text-xs font-mono text-dim/70 leading-relaxed break-all">
        {details.length ? details.join(" · ") : "--"}
      </div>
    </div>
  );
}
