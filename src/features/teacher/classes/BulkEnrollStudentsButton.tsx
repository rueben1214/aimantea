import React, { useRef } from 'react';
import { Upload } from 'lucide-react';
import { parseCSV as defaultParseCSV } from '../../../utils/pluginParsers.js';
import { TemplateSplitButton } from './TemplateSplitButton';

export interface BulkEnrollStudentsButtonProps {
  classId: string;
  lang: 'zh' | 'en';
  fetchClassStudents: (classId: string) => Promise<void> | void;
  fetchStudents: () => Promise<void> | void;
  parseCSV?: typeof defaultParseCSV;
  size?: 'sm' | 'md';
}

/**
 * CSV 批量加入学生。
 * 从 ClassStudentsPanel 抽出，使班级花名册工具栏和新版班级详情页头复用同一套导入逻辑。
 */
export function BulkEnrollStudentsButton({
  classId,
  lang,
  fetchClassStudents,
  fetchStudents,
  parseCSV = defaultParseCSV,
  size = 'sm',
}: BulkEnrollStudentsButtonProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = async (file: File) => {
    const text = await file.text();
    if (!text) return;

    const studentsToEnroll = parseCSV(text);
    if (studentsToEnroll.length === 0) {
      alert(
        lang === 'zh'
          ? '未能识别出有效的学生数据。请确保 CSV 文件包含 "学生姓名" (或 "name")，可选包含 "学号" (student_number) 和 "学生邮箱" (email) 字段。'
          : 'No valid student records found. Maintain at least a "name" column (and optional "student_number") in your CSV.',
      );
      return;
    }

    if (
      !window.confirm(
        lang === 'zh'
          ? `确认从此 CSV 导入并注册/加入 ${studentsToEnroll.length} 位学生到本班吗？`
          : `Are you sure you want to enroll ${studentsToEnroll.length} students from the selected CSV file into this class?`,
      )
    ) {
      return;
    }

    try {
      const res = await fetch(`/api/classes/${classId}/students/bulk-enroll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ students: studentsToEnroll }),
      });

      if (!res.ok) {
        alert(lang === 'zh' ? '导入失败，请稍后重试。' : 'Failed to import. Please retry.');
        return;
      }

      const data = await res.json();
      const created = (data.results || []).filter(
        (r: any) => r.status === 'created_and_enrolled' && r.initial_password,
      );
      const credLines = created
        .map((r: any) => `${r.student_number || '-'} / ${r.name} / ${r.initial_password}`)
        .join('\n');

      alert(
        lang === 'zh'
          ? `成功在该班级注册/加入了 ${data.count} 名学生！` +
              (credLines
                ? `\n\n🔑 以下 ${created.length} 名学生使用系统生成的初始密码（仅本次显示，请及时分发）：\n${credLines}`
                : '')
          : `Successfully enrolled ${data.count} students!` +
              (credLines
                ? `\n\n🔑 Initial passwords (shown once — distribute them now):\n${credLines}`
                : ''),
      );

      await Promise.all([fetchStudents(), fetchClassStudents(classId)]);
    } catch {
      alert(lang === 'zh' ? '处理过程出错，请检查格式后重试。' : 'An error occurred during CSV parsing.');
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".csv"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void handleFile(file);
        }}
      />
      <TemplateSplitButton
        lang={lang}
        tone="emerald"
        size={size}
        templateType="student"
        icon={<Upload size={size === 'md' ? 15 : 10} />}
        label={lang === 'zh' ? 'CSV 批量导入' : 'CSV Bulk Import'}
        mainTitle={lang === 'zh' ? '通过 CSV 批量加入学生' : 'Bulk Enroll via CSV file'}
        arrowLabel={lang === 'zh' ? '下载独立学生模板' : 'Download student template'}
        onMainClick={() => inputRef.current?.click()}
      />
    </>
  );
}
