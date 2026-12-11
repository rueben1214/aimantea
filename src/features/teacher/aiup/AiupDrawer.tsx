import React, { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

/**
 * AI-UP 风格右侧抽屉。
 *
 * 原站（grow.aiup-tech.com）的「查看教学内容」「开课班级」都是右侧滑出面板：
 * 左上 ✕、标题 `课程名 · 分类名`、点遮罩关闭、底部固定操作条。
 * 这里抽成通用组件，后续其它页面要加抽屉可直接复用。
 */
export function AiupDrawer({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="aiup-drawer-mask" onClick={onClose} role="presentation">
      <aside
        className="aiup-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="aiup-drawer-head">
          <button type="button" className="aiup-drawer-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 className="aiup-drawer-title">{title}</h2>
            {subtitle ? <div className="aiup-drawer-sub">{subtitle}</div> : null}
          </div>
        </header>
        <div className="aiup-drawer-body">{children}</div>
        {footer ? <footer className="aiup-drawer-foot">{footer}</footer> : null}
      </aside>
    </div>
  );
}
