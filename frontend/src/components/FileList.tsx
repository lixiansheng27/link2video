import type { FileInfo } from "../lib/api";

interface Props {
  files: FileInfo[];
  jobId: string;
}

export default function FileList({ files, jobId }: Props) {
  if (!files.length) {
    return (
      <div className="mt-4">
        <div className="px-3.5 py-3 border border-neon/10 rounded-lg bg-slate-950/30 text-sm text-slate-400">
          没有可下载文件
        </div>
      </div>
    );
  }

  return (
    <div className="mt-4">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-emerald-400 mb-2.5 font-mono">
        &#9745; Output Files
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
            className="flex justify-between items-center gap-3 px-3.5 py-3 border border-neon/10 rounded-lg bg-slate-950/30 mb-2 last:mb-0 transition-all hover:border-neon/25 hover:bg-slate-950/50 text-sm text-slate-400"
          >
            <div className="truncate">
              {type} · {name} · {sizeText}
            </div>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 text-cyan font-semibold text-[13px] px-3.5 py-1.5 border border-cyan/20 rounded-lg transition-all hover:bg-cyan/10 hover:border-cyan/40 hover:shadow-[0_0_12px_rgba(34,211,238,0.15)] font-mono"
            >
              Download
            </a>
          </div>
        );
      })}
    </div>
  );
}
