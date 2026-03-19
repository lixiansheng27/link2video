export interface ProgressData {
  stage?: string;
  status_text?: string;
  downloaded_bytes?: number;
  total_bytes?: number | null;
  percent?: number;
  speed_bps?: number;
  eta_seconds?: number;
  file_name?: string;
}

export interface FileInfo {
  path?: string;
  type?: string;
  size?: number;
  download_url?: string;
}

export interface MetadataInfo {
  title?: string;
  author?: string;
  duration?: number;
}

export interface JobResult {
  files?: FileInfo[];
  metadata?: MetadataInfo;
}

export interface JobData {
  job_id?: string;
  status: string;
  progress?: ProgressData;
  result?: JobResult;
  error?: string;
}

export interface CookieData {
  exists: boolean;
  size?: number;
  updated_at?: string;
  error?: string;
}

export interface AdminRecord {
  id: number;
  url: string;
  platform: string;
  title?: string;
  author?: string;
  duration?: number;
  tags: string[];
  status: string;
  error?: string;
  created_at: string;
  updated_at?: string;
}

export interface AdminListResponse {
  records: AdminRecord[];
  total: number;
  page: number;
  total_pages: number;
  all_tags: string[];
}

export async function createDownload(url: string): Promise<{ job_id: string }> {
  const resp = await fetch("/api/download", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  const data = await resp.json();
  if (!resp.ok) throw new Error(data.error || "创建失败");
  return data;
}

export async function getJob(jobId: string): Promise<JobData> {
  const resp = await fetch(`/api/jobs/${jobId}`);
  const data = await resp.json();
  if (!resp.ok) throw new Error(data.error || "查询失败");
  return data;
}

export async function getCookieStatus(): Promise<CookieData> {
  const resp = await fetch("/api/cookies");
  const data = await resp.json();
  if (!resp.ok) throw new Error(data.error || "读取失败");
  return data;
}

export async function uploadCookies(file: File): Promise<void> {
  const formData = new FormData();
  formData.append("file", file);
  const resp = await fetch("/api/cookies", { method: "POST", body: formData });
  const data = await resp.json();
  if (!resp.ok) throw new Error(data.error || "上传失败");
}

export async function getAdminRecords(params: {
  page: number;
  per_page: number;
  tag?: string;
  search?: string;
}): Promise<AdminListResponse> {
  const sp = new URLSearchParams({
    page: String(params.page),
    per_page: String(params.per_page),
    sort: "created_at_desc",
  });
  if (params.tag) sp.set("tag", params.tag);
  if (params.search) sp.set("search", params.search);
  const resp = await fetch("/api/admin/records?" + sp.toString());
  return resp.json();
}

export async function updateRecordTags(
  id: number,
  tags: string[],
): Promise<void> {
  const resp = await fetch(`/api/admin/records/${id}/tags`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tags }),
  });
  if (!resp.ok) {
    const err = await resp.json();
    throw new Error(err.error || "保存失败");
  }
}

export async function deleteRecord(id: number): Promise<void> {
  const resp = await fetch(`/api/admin/records/${id}`, { method: "DELETE" });
  if (!resp.ok) {
    const err = await resp.json();
    throw new Error(err.error || "删除失败");
  }
}

export function buildExportUrl(
  format: string,
  tag?: string,
  search?: string,
): string {
  const params = new URLSearchParams({ format });
  if (tag) params.set("tag", tag);
  if (search) params.set("search", search);
  return "/api/admin/export?" + params.toString();
}
