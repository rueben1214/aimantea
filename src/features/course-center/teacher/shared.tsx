import React, { useCallback, useRef, useState } from 'react';
import { uploadCourseMedia, readVideoDuration } from '../api';

/** 轻量提示：调用 show(msg)，1.8s 后自动消失。show 引用稳定，可安全作为 effect 依赖。 */
export function useCcToast(): [string | null, (m: string) => void] {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((m: string) => {
    setMsg(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 1800);
  }, []);
  return [msg, show];
}

export function CcToast({ msg }: { msg: string | null }) {
  if (!msg) return null;
  return <div className="cc-toast">{msg}</div>;
}

export function UploadButton(props: {
  accept: string;
  label: string;
  kind?: 'video' | 'file' | 'image';
  withDuration?: boolean;
  onUploaded: (asset: { assetId: string; fileName: string; durationSec?: number | null }) => void | Promise<void>;
  variant?: 'default' | 'primary' | 'sm';
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = () => inputRef.current?.click();

  const onChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setProgress(0);
    try {
      const durationSec =
        props.withDuration && file.type.startsWith('video/')
          ? await readVideoDuration(file)
          : undefined;
      const res = await uploadCourseMedia(file, {
        durationSec,
        onProgress: (r) => setProgress(r),
      });
      await props.onUploaded({
        assetId: res.assetId,
        fileName: res.fileName,
        durationSec: res.durationSec ?? durationSec ?? null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传失败');
    } finally {
      setProgress(null);
    }
  };

  const cls =
    'cc-btn' +
    (props.variant === 'primary' ? ' cc-btn-primary' : '') +
    (props.variant === 'sm' ? ' cc-btn-sm' : '');

  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 4 }}>
      <button type="button" className={cls} onClick={pick} disabled={props.disabled || progress !== null}>
        {progress !== null ? `上传中 ${Math.round(progress * 100)}%` : props.label}
      </button>
      {error && <span style={{ color: '#e5484d', fontSize: 12 }}>{error}</span>}
      <input ref={inputRef} type="file" accept={props.accept} style={{ display: 'none' }} onChange={onChange} />
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={'cc-badge' + (status === 'published' ? '' : ' cc-badge-gray')} style={{ position: 'static' }}>
      {status === 'published' ? '已发布' : '草稿'}
    </span>
  );
}
