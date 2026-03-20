import type { FileInfo } from "../lib/api";

interface Props {
  files: FileInfo[];
  jobId: string;
}

/* 文件类型 SVG 图标 */
function VideoIcon() {
  return (
    <svg className="w-4 h-4 text-aurora-violet" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18" />
      <line x1="7" y1="2" x2="7" y2="22" />
      <line x1="17" y1="2" x2="17" y2="22" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <line x1="2" y1="7" x2="7" y2="7" />
      <line x1="2" y1="17" x2="7" y2="17" />
      <line x1="17" y1="7" x2="22" y2="7" />
      <line x1="17" y1="17" x2="22" y2="17" />
    </svg>
  );
}

function ImageIcon() {
  return (
    <svg className="w-4 h-4 text-aurora-cyan" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg className="w-4 h-4 text-aurora-blue" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M13 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V9l-7-7z" />
      <polyline points="13 2 13 9 20 9" />
    </svg>
  );
}

function getFileTypeIcon(type: string, name: string) {
  const ext = name.split(".").pop()?.toLowerCase() || "";
  if (type === "video" || ["mp4", "mkv", "webm", "avi", "mov", "flv"].includes(ext)) return <VideoIcon />;
  if (type === "cover" || ["jpg", "jpeg", "png", "webp", "gif", "bmp"].includes(ext)) return <ImageIcon />;
  return <FileIcon />;
}

export default function FileList({ files, jobId }: Props) {
  if (!files.length) {
    return (
      <div className="mt-4">
        <div className="px-4 py-3 border border-white/[0.04] rounded-xl bg-white/[0.02] text-sm text-dim">
          没有可下载文件
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4 stagger-children">
      {/* header */}
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-emerald-400/80 mb-3 font-mono">
        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
        Output Files
      </div>

      {files.map((file, i) => {
        const name = file.path || "unknown";
        const type = file.type || "file";
        const size = Number(file.size || 0);
        const sizeText = size > 0 ? `${(size / 1024 / 1024).toFixed(2)} MB` : "-";
        const url =
          jobId && file.path
            ? `/api/files/${jobId}/${encodeURIComponent(file.path)}`
            : file.download_url || "#";

        return (
          <div
            key={i}
            className="group flex justify-between items-center gap-3 px-4 py-3 border border-white/[0.04] rounded-xl bg-white/[0.015] mb-2 last:mb-0 transition-all duration-300 hover:border-cyan/15 hover:bg-white/[0.03] hover:shadow-[0_0_20px_rgba(34,211,238,0.04)] text-sm text-slate-400"
          >
            <div className="flex items-center gap-3 truncate">
              {getFileTypeIcon(type, name)}
              <span className="truncate">
                <span className="text-slate-300">{name}</span>
                <span className="text-dim/60 ml-2">{sizeText}</span>
              </span>
            </div>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 inline-flex items-center gap-1.5 text-cyan/80 font-semibold text-[13px] px-4 py-1.5 border border-cyan/15 rounded-lg transition-all duration-300 hover:text-cyan hover:bg-cyan/[0.08] hover:border-cyan/30 hover:shadow-[0_0_16px_rgba(34,211,238,0.12)] font-mono cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Download
            </a>
          </div>
        );
      })}
    </div>
  );
}
