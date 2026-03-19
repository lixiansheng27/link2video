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

  return (
    <div className="mt-4 border border-neon/10 rounded-xl p-4 bg-slate-950/40 relative overflow-hidden">
      {/* top glow line */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-cyan to-transparent opacity-30" />

      <div className="flex justify-between items-center gap-2 text-sm text-slate-400 mb-3">
        <span>{statusMessage}</span>
        <span className="font-mono text-cyan font-semibold text-sm min-w-[56px] text-right">
          {percentText}
        </span>
      </div>

      <div className="w-full h-1.5 rounded-full bg-slate-800/80 overflow-hidden">
        <div
          className={`h-full rounded-full bg-gradient-to-r from-cyan to-blue-500 shadow-[0_0_12px_rgba(34,211,238,0.4)] transition-[width] duration-300 relative ${indeterminate ? "animate-progress-ind" : ""}`}
          style={{ width: indeterminate ? undefined : barWidth }}
        >
          <div className="absolute right-0 top-0 w-5 h-full bg-gradient-to-r from-transparent to-white/30 rounded-full" />
        </div>
      </div>

      <div className="mt-2.5 text-xs font-mono text-dim leading-relaxed break-all">
        {details.length ? details.join(" · ") : "--"}
      </div>
    </div>
  );
}
