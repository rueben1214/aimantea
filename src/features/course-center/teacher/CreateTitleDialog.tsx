import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import '../course-center.css';

type CreateTitleDialogProps = {
  open: boolean;
  title: string;
  label: string;
  placeholder?: string;
  confirmText?: string;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (title: string) => void | Promise<void>;
};

export default function CreateTitleDialog({
  open,
  title,
  label,
  placeholder,
  confirmText = '创建',
  busy = false,
  error,
  onClose,
  onSubmit,
}: CreateTitleDialogProps) {
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setValue('');
      const timer = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  if (!open) return null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    await onSubmit(trimmed);
  };

  return (
    <div
      className="cc-root cc-modal-mask"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <form
        className="cc-modal"
        style={{ width: 'min(460px, 100%)' }}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onSubmit={submit}
      >
        <div className="cc-modal-head">
          <strong>{title}</strong>
          <button
            type="button"
            className="cc-btn cc-btn-sm"
            onClick={onClose}
            disabled={busy}
            aria-label="关闭"
          >
            <X size={14} />
          </button>
        </div>

        <label className="cc-label" style={{ marginTop: 0 }} htmlFor="create-resource-title">
          {label}
        </label>
        <input
          id="create-resource-title"
          ref={inputRef}
          className="cc-input"
          value={value}
          maxLength={100}
          placeholder={placeholder}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !busy) onClose();
          }}
        />

        {error && (
          <div className="cc-assign-error" style={{ marginTop: 12 }}>
            {error}
          </div>
        )}

        <div className="cc-modal-actions">
          <button type="button" className="cc-btn" onClick={onClose} disabled={busy}>
            取消
          </button>
          <button
            type="submit"
            className="cc-btn cc-btn-primary"
            disabled={busy || !value.trim()}
          >
            {busy ? '创建中…' : confirmText}
          </button>
        </div>
      </form>
    </div>
  );
}
