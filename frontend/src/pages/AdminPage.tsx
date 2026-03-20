import { useState, useEffect, useCallback, useRef } from "react";
import Layout from "../components/Layout";
import { TagChip, TagMini } from "../components/TagChip";
import {
  getAdminRecords,
  updateRecordTags,
  deleteRecord as apiDeleteRecord,
  buildExportUrl,
  getCookieStatus,
  uploadCookies,
  type AdminRecord,
} from "../lib/api";
import { truncate, formatChinaTime } from "../lib/utils";

const platformStyles: Record<string, string> = {
  douyin: "bg-rose-500/15 text-rose-400",
  bilibili: "bg-blue-500/15 text-blue-400",
  youtube: "bg-red-500/15 text-red-400",
};

const statusStyles: Record<string, { cls: string; label: string }> = {
  success: { cls: "bg-emerald-500/15 text-emerald-400", label: "成功" },
  failed: { cls: "bg-red-500/15 text-red-400", label: "失败" },
  pending: { cls: "bg-yellow-500/15 text-yellow-400", label: "等待中" },
  downloading: { cls: "bg-blue-500/15 text-blue-400", label: "下载中" },
};

function formatTime(iso: string) {
  if (!iso) return "-";
  try {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return iso;
  }
}

/* SVG 图标 */
function SearchIcon() {
  return (
    <svg className="w-4 h-4 text-dim/50 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function ExportIcon() {
  return (
    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
      <path d="M10 11v6" /><path d="M14 11v6" />
      <path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2" />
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

function CookieIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <circle cx="8" cy="9" r="1" fill="currentColor" />
      <circle cx="15" cy="8" r="1" fill="currentColor" />
      <circle cx="10" cy="15" r="1" fill="currentColor" />
      <circle cx="16" cy="13" r="1" fill="currentColor" />
    </svg>
  );
}

export default function AdminPage() {
  const [records, setRecords] = useState<AdminRecord[]>([]);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [currentTag, setCurrentTag] = useState("");
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTags, setEditTags] = useState<string[]>([]);
  const [newTagValue, setNewTagValue] = useState("");

  // Cookies 管理
  const [cookieText, setCookieText] = useState("检测中...");
  const [cookieStatus, setCookieStatus] = useState<"" | "success" | "error">("");
  const [cookieLoading, setCookieLoading] = useState(false);
  const cookieInputRef = useRef<HTMLInputElement>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadRecords = useCallback(
    async (page: number, tag: string, searchStr: string) => {
      try {
        const data = await getAdminRecords({
          page, per_page: 20,
          tag: tag || undefined,
          search: searchStr || undefined,
        });
        setRecords(data.records);
        setAllTags(data.all_tags);
        setTotal(data.total);
        setTotalPages(data.total_pages);
      } catch { setRecords([]); }
    },
    [],
  );

  const refreshCookieStatus = useCallback(async () => {
    try {
      const data = await getCookieStatus();
      if (!data.exists) {
        setCookieText("未上传");
        setCookieStatus("");
        return;
      }
      const kb = ((data.size || 0) / 1024).toFixed(1);
      const updatedAt = formatChinaTime(data.updated_at || "");
      setCookieText(`已就绪（${kb} KB，${updatedAt}）`);
      setCookieStatus("success");
    } catch (err) {
      setCookieText(`读取异常：${(err as Error).message}`);
      setCookieStatus("error");
    }
  }, []);

  const handleCookieUpload = useCallback(
    async (file: File) => {
      setCookieLoading(true);
      setCookieText("正在上传...");
      setCookieStatus("");
      try {
        await uploadCookies(file);
        setCookieText("上传成功");
        setCookieStatus("success");
        await refreshCookieStatus();
      } catch (err) {
        setCookieText(`上传失败：${(err as Error).message}`);
        setCookieStatus("error");
      } finally {
        setCookieLoading(false);
        if (cookieInputRef.current) cookieInputRef.current.value = "";
      }
    },
    [refreshCookieStatus],
  );

  useEffect(() => {
    loadRecords(currentPage, currentTag, search);
  }, [currentPage, currentTag, loadRecords, search]);

  useEffect(() => {
    refreshCookieStatus();
  }, [refreshCookieStatus]);

  const handleSearchInput = (value: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setSearch(value);
      setCurrentPage(1);
    }, 300);
  };

  const handleTagFilter = (tag: string) => { setCurrentTag(tag); setCurrentPage(1); };
  const startEdit = (record: AdminRecord) => { setEditingId(record.id); setEditTags([...record.tags]); setNewTagValue(""); };
  const cancelEdit = () => { setEditingId(null); setEditTags([]); setNewTagValue(""); };

  const handleSaveTags = async (recordId: number) => {
    const tags = [...editTags];
    if (newTagValue.trim()) tags.push(newTagValue.trim());
    try {
      await updateRecordTags(recordId, tags);
      cancelEdit();
      loadRecords(currentPage, currentTag, search);
    } catch (err) { alert((err as Error).message); }
  };

  const handleDelete = async (recordId: number) => {
    if (!confirm("确定要删除这条记录吗？")) return;
    try {
      await apiDeleteRecord(recordId);
      loadRecords(currentPage, currentTag, search);
    } catch (err) { alert((err as Error).message); }
  };

  const handleNewTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const val = newTagValue.replace(",", "").trim();
      if (!val) return;
      setEditTags((prev) => [...prev, val]);
      setNewTagValue("");
    }
  };

  return (
    <Layout>
      {/* header card */}
      <section className="glass-card">
        <div className="flex justify-between items-start flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-100 mb-1 flex items-center gap-2">
              <svg className="w-5 h-5 text-cyan/70" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
                <rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
              </svg>
              视频下载记录管理
            </h1>
            <p className="text-slate-400/70 text-sm">
              查看所有视频下载记录，管理标签，搜索和导出数据。
            </p>
          </div>
          <a href="/" className="inline-flex items-center gap-1 text-cyan/70 text-sm font-semibold hover:text-cyan transition-colors cursor-pointer">
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />
            </svg>
            返回首页
          </a>
        </div>

        {/* toolbar */}
        <div className="flex gap-2.5 flex-wrap items-center mt-4">
          <div className="flex-1 min-w-[200px] relative">
            <SearchIcon />
            <input
              type="text"
              placeholder="搜索标题、链接或标签..."
              onChange={(e) => handleSearchInput(e.target.value)}
              className="input-glow !pl-9 !py-2.5"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => window.open(buildExportUrl("csv", currentTag, search))}
              className="btn-ghost inline-flex items-center gap-1.5 !text-xs !px-3 !py-2 cursor-pointer"
            >
              <ExportIcon /> CSV
            </button>
            <button
              onClick={() => window.open(buildExportUrl("json", currentTag, search))}
              className="btn-ghost inline-flex items-center gap-1.5 !text-xs !px-3 !py-2 cursor-pointer"
            >
              <ExportIcon /> JSON
            </button>
          </div>
        </div>

        {/* tag bar */}
        <div className="flex gap-1.5 flex-wrap mt-3">
          <TagChip label="全部" active={!currentTag} onClick={() => handleTagFilter("")} />
          {allTags.map((t) => (
            <TagChip key={t} label={t} active={currentTag === t} onClick={() => handleTagFilter(t)} />
          ))}
        </div>
      </section>

      {/* cookies management */}
      <section className="glass-card">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500/20 to-orange-500/20 flex items-center justify-center">
              <CookieIcon className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-200">Cookies 管理</h2>
              <div className={`text-xs font-mono mt-0.5 flex items-center gap-1.5 ${
                cookieStatus === "success" ? "text-emerald-400"
                : cookieStatus === "error" ? "text-red-400"
                : "text-dim/60"
              }`}>
                <span className={`w-[5px] h-[5px] rounded-full shrink-0 ${
                  cookieStatus === "success" ? "bg-emerald-400 shadow-[0_0_6px_#34d399]"
                  : cookieStatus === "error" ? "bg-red-400 shadow-[0_0_6px_#f87171]"
                  : "bg-dim/40"
                }`} />
                {cookieText}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => cookieInputRef.current?.click()}
              disabled={cookieLoading}
              className="btn-ghost inline-flex items-center gap-1.5 !text-xs !px-3 !py-2 cursor-pointer"
            >
              <UploadIcon className="w-3.5 h-3.5" />
              上传 cookies.txt
            </button>
            <input
              ref={cookieInputRef}
              type="file"
              accept=".txt,text/plain"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleCookieUpload(file);
              }}
            />
          </div>
        </div>
      </section>

      {/* records table */}
      <section className="glass-card !p-0 overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-white/[0.06]">
              {["标题", "链接", "平台", "标签", "状态", "时间", "操作"].map((h) => (
                <th key={h} className="text-left px-4 py-3.5 text-[11px] font-semibold uppercase tracking-wider text-dim/60 whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {records.map((r) => {
              const pStyle = platformStyles[r.platform] || "bg-slate-700/30 text-slate-400";
              const sInfo = statusStyles[r.status] || statusStyles.pending;
              const isEditing = editingId === r.id;

              return (
                <tr key={r.id} className="border-b border-white/[0.03] hover:bg-white/[0.015] transition-colors duration-200">
                  <td className="px-4 py-3 max-w-[200px] truncate text-slate-300" title={r.title || ""}>
                    {r.title || "-"}
                  </td>
                  <td className="px-4 py-3 max-w-[220px] truncate text-dim/60 text-[13px]" title={r.url}>
                    {truncate(r.url, 40)}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${pStyle}`}>
                      {r.platform}
                    </span>
                  </td>
                  <td className="px-4 py-3 min-w-[140px]">
                    {isEditing ? (
                      <div className="flex flex-wrap gap-1 items-center">
                        {editTags.map((tag, idx) => (
                          <TagMini key={idx} label={tag} onRemove={() => setEditTags((prev) => prev.filter((_, i) => i !== idx))} />
                        ))}
                        <input
                          type="text" value={newTagValue}
                          onChange={(e) => setNewTagValue(e.target.value)}
                          onKeyDown={handleNewTagKeyDown}
                          placeholder="新标签"
                          className="border border-white/[0.08] rounded-md px-2 py-0.5 text-xs bg-transparent text-slate-200 outline-none w-16 focus:border-cyan transition-colors"
                        />
                        <div className="flex gap-1 mt-1">
                          <button onClick={() => handleSaveTags(r.id)} className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 transition-colors cursor-pointer">
                            保存
                          </button>
                          <button onClick={cancelEdit} className="px-2 py-0.5 rounded-md text-[11px] font-semibold border border-white/[0.06] text-dim hover:text-slate-300 transition-colors cursor-pointer">
                            取消
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1 cursor-pointer min-h-[24px] items-center" onClick={() => startEdit(r)}>
                        {r.tags.length ? (
                          r.tags.map((t, i) => <TagMini key={i} label={t} />)
                        ) : (
                          <span className="text-dim/40 text-xs">点击添加</span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${sInfo.cls}`}>
                      {sInfo.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-[13px] text-dim/50">
                    {formatTime(r.created_at)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <button
                      onClick={() => handleDelete(r.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-red-500/10 text-red-400/70 hover:bg-red-500/20 hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <TrashIcon />
                      删除
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {records.length === 0 && (
          <div className="text-center py-16 text-dim/40 text-sm">暂无记录</div>
        )}
      </section>

      {/* pagination */}
      <div className="flex justify-between items-center mt-4 text-[13px] text-dim/50">
        <span>
          {total > 0 ? `共 ${total} 条记录，第 ${currentPage}/${totalPages} 页` : ""}
        </span>
        <div className="flex gap-2">
          <button
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => p - 1)}
            className="btn-ghost !text-xs !px-3 !py-1.5 cursor-pointer"
          >
            上一页
          </button>
          <button
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => p + 1)}
            className="btn-ghost !text-xs !px-3 !py-1.5 cursor-pointer"
          >
            下一页
          </button>
        </div>
      </div>

      {/* footer */}
      <footer className="text-center mt-12 text-xs text-dim/40 font-mono">
        <a href="/" className="text-dim/40 hover:text-cyan transition-colors duration-300 cursor-pointer">Home</a>
        {" "}&middot;{" "}
        <span className="aurora-text font-semibold">Link2Video Admin</span>
      </footer>
    </Layout>
  );
}
