import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, FileDown } from 'lucide-react';
import { downloadCSVTemplate } from '../../../services/bulkImportService';

export type CsvTemplateType = 'class' | 'student';

type TemplateSplitButtonProps = {
  lang: 'zh' | 'en';
  tone: 'indigo' | 'emerald';
  icon: React.ReactNode;
  label: React.ReactNode;
  mainTitle?: string;
  arrowLabel?: string;
  templateType: CsvTemplateType;
  mainDisabled?: boolean;
  size?: 'sm' | 'md';
  onMainClick: () => void;
};

const TONE_STYLES = {
  indigo: {
    button:
      'bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border-indigo-200',
    arrow:
      'bg-indigo-50 text-indigo-600 hover:bg-indigo-100 border-indigo-200 hover:border-indigo-300',
    divider: 'border-indigo-200',
    menuIcon: 'text-indigo-600',
  },
  emerald: {
    button:
      'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200',
    arrow:
      'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200 hover:border-emerald-300',
    divider: 'border-emerald-200',
    menuIcon: 'text-emerald-700',
  },
} as const;

const SIZE_STYLES = {
  sm: {
    main: 'gap-1 px-2.5 py-1.5 text-xs',
    arrow: 'px-1.5 py-1.5',
    iconSize: 12,
  },
  md: {
    main: 'h-[38px] gap-1.5 px-[18px] text-[13px] font-bold',
    arrow: 'h-[38px] px-2.5',
    iconSize: 15,
  },
} as const;

export function TemplateSplitButton({
  lang,
  tone,
  icon,
  label,
  mainTitle,
  arrowLabel,
  templateType,
  mainDisabled = false,
  size = 'sm',
  onMainClick,
}: TemplateSplitButtonProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const styles = TONE_STYLES[tone];
  const sizeStyles = SIZE_STYLES[size];

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const templateLabel =
    templateType === 'class'
      ? lang === 'zh'
        ? '下载班级与学生模板'
        : 'Class & Students Template'
      : lang === 'zh'
        ? '下载独立学生模板'
        : 'Independent Students Template';

  const resolvedArrowLabel =
    arrowLabel ?? (lang === 'zh' ? '更多模板选项' : 'More template options');

  return (
    <div ref={rootRef} className="relative inline-flex items-stretch">
      <button
        type="button"
        onClick={onMainClick}
        title={mainTitle}
        disabled={mainDisabled}
        className={`flex items-center rounded-l-lg border font-semibold shadow-sm transition-colors cursor-pointer disabled:cursor-wait disabled:opacity-60 ${sizeStyles.main} ${styles.button}`}
      >
        {icon}
        {label}
      </button>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={resolvedArrowLabel}
        title={resolvedArrowLabel}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        className={`flex items-center justify-center rounded-r-lg border border-l-0 shadow-sm transition-colors cursor-pointer ${sizeStyles.arrow} ${styles.arrow}`}
      >
        <ChevronDown size={sizeStyles.iconSize} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-50 mt-1.5 min-w-[210px] rounded-lg border border-slate-200 bg-white p-1 shadow-xl"
          onClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              downloadCSVTemplate(templateType, lang);
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
          >
            <FileDown size={13} className={styles.menuIcon} />
            {templateLabel}
          </button>
        </div>
      )}
    </div>
  );
}
