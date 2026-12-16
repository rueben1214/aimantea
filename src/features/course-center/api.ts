/**
 * 课程中心前端 API 封装（097）。
 * 教师端与学生端共用；所有接口同源、cookie 会话。
 */

const BASE = '/api/course-center';

async function request<T = any>(method: string, url: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, headers: {} };
  if (body !== undefined) {
    (init.headers as Record<string, string>)['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  const res = await fetch(url, init);
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    throw new Error(data?.error || `请求失败（${res.status}）`);
  }
  return data as T;
}

export const ccApi = {
  get: <T = any>(url: string) => request<T>('GET', `${BASE}${url}`),
  post: <T = any>(url: string, body?: unknown) => request<T>('POST', `${BASE}${url}`, body ?? {}),
  put: <T = any>(url: string, body?: unknown) => request<T>('PUT', `${BASE}${url}`, body ?? {}),
  del: <T = any>(url: string) => request<T>('DELETE', `${BASE}${url}`),
};

/** 媒体访问地址（视频/PDF/图片，走支持 Range 的鉴权流） */
export function mediaUrl(assetId?: string | null): string {
  return assetId ? `${BASE}/media/${assetId}` : '';
}

/**
 * 上传媒体文件（原始二进制）。
 * @param durationSec 前端读到的视频时长（可选）
 */
export async function uploadCourseMedia(
  file: File,
  opts: { durationSec?: number; onProgress?: (ratio: number) => void } = {},
): Promise<{ assetId: string; fileUrl: string; fileName: string; durationSec?: number | null }> {
  const qs = new URLSearchParams({ filename: file.name });
  if (opts.durationSec) qs.set('durationSec', String(Math.round(opts.durationSec)));

  // 大文件用 XHR 以支持上传进度；body 直接发送 File。
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}/upload?${qs.toString()}`);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && opts.onProgress) opts.onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && data.assetId) resolve(data);
        else reject(new Error(data?.error || `上传失败（${xhr.status}）`));
      } catch {
        reject(new Error(`上传失败（${xhr.status}）`));
      }
    };
    xhr.onerror = () => reject(new Error('网络错误，上传中断'));
    xhr.send(file);
  });
}

/** 在浏览器中读取视频时长（秒） */
export function readVideoDuration(file: File): Promise<number | undefined> {
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () => {
        const d = v.duration && Number.isFinite(v.duration) ? v.duration : undefined;
        URL.revokeObjectURL(url);
        resolve(d);
      };
      v.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(undefined);
      };
      v.src = url;
    } catch {
      resolve(undefined);
    }
  });
}

export function formatDuration(sec?: number | null): string {
  if (!sec || sec <= 0) return '';
  const s = Math.round(sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}:${String(m % 60).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }
  return `${m}:${String(r).padStart(2, '0')}`;
}
