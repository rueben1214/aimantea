import { useRef, useState, type ChangeEvent } from 'react';
import { Loader2, Upload } from 'lucide-react';
import { TemplateSplitButton } from './TemplateSplitButton';

export type ManualImportResult = {
  success: boolean;
  message: string;
} | void;

export interface ManualImportButtonProps {
  lang: 'zh' | 'en';
  onImportFile: (file: File) => Promise<ManualImportResult>;
}

export function ManualImportButton({ lang, onImportFile }: ManualImportButtonProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // 允许连续选择同一个文件时再次触发 change。
    event.target.value = '';
    if (!file) return;

    setImporting(true);
    try {
      const result = await onImportFile(file);
      if (result?.message) {
        window.alert(result.message);
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <>
      <TemplateSplitButton
        lang={lang}
        tone="indigo"
        templateType="class"
        mainDisabled={importing}
        icon={importing ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
        label={lang === 'zh' ? '手动导入数据' : 'Manual Import'}
        arrowLabel={lang === 'zh' ? '下载班级导入模板' : 'Download class template'}
        onMainClick={() => fileInputRef.current?.click()}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.json"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={handleFileChange}
      />
    </>
  );
}
