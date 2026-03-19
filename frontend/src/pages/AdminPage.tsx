import { useState, useEffect, useCallback, useRef } from "react";
import Layout from "../components/Layout";
import { TagChip, TagMini } from "../components/TagChip";
import {
  getAdminRecords,
  updateRecordTags,
  deleteRecord as apiDeleteRecord,
  buildExportUrl,
  type AdminRecord,
} from "../lib/api";
import { truncate } from "../lib/utils";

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

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadRecords = useCallback(
    async (page: number, tag: string, searchStr: string) => {
      try {
        const data = await getAdminRecords({
          page,
          per_page: 20,
          tag: tag || undefined,
          search: searchStr || undefined,
        });
        setRecords(data.records);
        setAllTags(data.all_tags);
        setTotal(data.total);
        setTotalPages(data.total_pages);
      } catch {
        setRecords([]);
      }
    },
    [],
  );

  useEffect(() => {
    loadRecords(currentPage, currentTag, search);
  }, [currentPage, currentTag, loadRecords, search]);

  const handleSearchInput = (value: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setSearch(value);
      setCurrentPage(1);
    }, 300);
  };

  const handleTagFilter = (tag: string) => {
    setCurrentTag(tag);
    setCurrentPage(1);
  };

  const startEdit = (record: AdminRecord) => {
    setEditingId(record.id);
    setEditTags([...record.tags]);
    setNewTagValue("");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditTags([]);
    setNewTagValue("");
  };

  const handleSaveTags = async (recordId: number) => {
    const tags = [...editTags];
    if (newTagValue.trim()) tags.push(newTagValue.trim());
    try {
      await updateRecordTags(recordId, tags);
      cancelEdit();
      loadRecords(currentPage, currentTag, search);
    } catch (err) {
      alert((err as Error).message);
    }
  };

  const handleDelete = async (recordId: number) => {
    if (!confirm("确定要删除这条记录吗？")) return;
    try {
      await apiDeleteRecord(recordId);
      loadRecords(currentPage, currentTag, search);
    } catch (err) {
      alert((err as Error).message);
    }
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
            <h1 className="text-xl font-bold text-slate-100 mb-1">
              视频下载记录管理
            </h1>
            <p className="text-slate-400 text-sm">
              查看所有视频下载记录，管理标签，搜索和导出数据。
            </p>
          </div>
          <a
            href="/"
            className="text-cyan text-sm font-semibold hover:underline whitespace-nowrap"
          >
            返回首页
          </a>
        </div>

        {/* toolbar */}
        <div className="flex gap-2.5 flex-wrap items-center mt-4">
          <input
            type="text"
            placeholder="搜索标题、链接或标签..."
            onChange={(e) => handleSearchInput(e.target.value)}
            className="flex-1 min-w-[200px] bg-slate-950/60 border border-neon/10 rounded-lg px-3.5 py-2.5 text-sm text-slate-200 outline-none transition-all placeholder:text-dim focus:border-cyan focus:shadow-[0_0_0_3px_rgba(34,211,238,0.1)]"
          />
          <div className="flex gap-2">
            <button
              onClick={() => window.open(buildExportUrl("csv", currentTag, search))}
              className="border border-neon/10 rounded-lg bg-slate-800/50 text-slate-400 px-3 py-2 text-xs font-semibold hover:border-neon/25 hover:text-slate-200 transition-all"
            >
              导出 CSV
            </button>
            <button
              onClick={() => window.open(buildExportUrl("json", currentTag, search))}
              className="border border-neon/10 rounded-lg bg-slate-800/50 text-slate-400 px-3 py-2 text-xs font-semibold hover:border-neon/25 hover:text-slate-200 transition-all"
            >
              导出 JSON
            </button>
          </div>
        </div>

        {/* tag bar */}
        <div className="flex gap-1.5 flex-wrap mt-3">
          <TagChip
            label="全部"
            active={!currentTag}
            onClick={() => handleTagFilter("")}
          />
          {allTags.map((t) => (
            <TagChip
              key={t}
              label={t}
              active={currentTag === t}
              onClick={() => handleTagFilter(t)}
            />
          ))}
        </div>
      </section>

      {/* records table */}
      <section className="glass-card !p-0 overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b-2 border-neon/10">
              {["标题", "链接", "平台", "标签", "状态", "时间", "操作"].map(
                (h) => (
                  <th
                    key={h}
                    className="text-left px-3 py-3 text-[11px] font-semibold uppercase tracking-wider text-dim whitespace-nowrap"
                  >
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {records.map((r) => {
              const pStyle =
                platformStyles[r.platform] || "bg-slate-700/30 text-slate-400";
              const sInfo = statusStyles[r.status] || statusStyles.pending;
              const isEditing = editingId === r.id;

              return (
                <tr
                  key={r.id}
                  className="border-b border-neon/5 hover:bg-neon/[0.02] transition-colors"
                >
                  <td
                    className="px-3 py-3 max-w-[200px] truncate"
                    title={r.title || ""}
                  >
                    {r.title || "-"}
                  </td>
                  <td
                    className="px-3 py-3 max-w-[220px] truncate text-dim text-[13px]"
                    title={r.url}
                  >
                    {truncate(r.url, 40)}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${pStyle}`}
                    >
                      {r.platform}
                    </span>
                  </td>
                  <td className="px-3 py-3 min-w-[140px]">
                    {isEditing ? (
                      <div className="flex flex-wrap gap-1 items-center">
                        {editTags.map((tag, idx) => (
                          <TagMini
                            key={idx}
                            label={tag}
                            onRemove={() =>
                              setEditTags((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                          />
                        ))}
                        <input
                          type="text"
                          value={newTagValue}
                          onChange={(e) => setNewTagValue(e.target.value)}
                          onKeyDown={handleNewTagKeyDown}
                          placeholder="新标签"
                          className="border border-neon/10 rounded-md px-2 py-0.5 text-xs bg-transparent text-slate-200 outline-none w-16 focus:border-cyan"
                        />
                        <div className="flex gap-1 mt-1">
                          <button
                            onClick={() => handleSaveTags(r.id)}
                            className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30 transition-colors"
                          >
                            保存
                          </button>
                          <button
                            onClick={cancelEdit}
                            className="px-2 py-0.5 rounded-md text-[11px] font-semibold border border-neon/10 text-dim hover:text-slate-300 transition-colors"
                          >
                            取消
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className="flex flex-wrap gap-1 cursor-pointer min-h-[24px] items-center"
                        onClick={() => startEdit(r)}
                      >
                        {r.tags.length ? (
                          r.tags.map((t, i) => <TagMini key={i} label={t} />)
                        ) : (
                          <span className="text-dim text-xs">无标签</span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${sInfo.cls}`}
                    >
                      {sInfo.label}
                    </span>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap text-[13px] text-dim">
                    {formatTime(r.created_at)}
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <button
                      onClick={() => handleDelete(r.id)}
                      className="px-2.5 py-1 rounded-md text-xs font-semibold bg-red-500/15 text-red-400 hover:bg-red-500/25 transition-colors"
                    >
                      删除
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {records.length === 0 && (
          <div className="text-center py-12 text-dim text-sm">暂无记录</div>
        )}
      </section>

      {/* pagination */}
      <div className="flex justify-between items-center mt-4 text-[13px] text-dim">
        <span>
          {total > 0
            ? `共 ${total} 条记录，第 ${currentPage}/${totalPages} 页`
            : ""}
        </span>
        <div className="flex gap-2">
          <button
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => p - 1)}
            className="border border-neon/10 rounded-lg bg-slate-800/50 text-slate-400 px-3 py-1.5 text-xs font-semibold hover:border-neon/25 hover:text-slate-200 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            上一页
          </button>
          <button
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => p + 1)}
            className="border border-neon/10 rounded-lg bg-slate-800/50 text-slate-400 px-3 py-1.5 text-xs font-semibold hover:border-neon/25 hover:text-slate-200 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            下一页
          </button>
        </div>
      </div>

      {/* footer */}
      <footer className="text-center mt-10 text-xs text-dim font-mono">
        <a href="/" className="text-dim hover:text-cyan transition-colors">
          Home
        </a>{" "}
        &middot; Link2Video Admin
      </footer>
    </Layout>
  );
}
