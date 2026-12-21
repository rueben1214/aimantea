import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { StudentType } from '../../../types/app';

/**
 * 单班详情的极简学生名册：卡片展示姓名，支持按姓名/学号快速搜索。
 */
export function ClassStudentNameList({ students }: { students: StudentType[] }) {
  const [query, setQuery] = useState('');

  const filteredStudents = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return students;

    return students.filter((student) => {
      const name = student.name?.toLowerCase() ?? '';
      const number = student.student_number?.toLowerCase() ?? '';
      return name.includes(keyword) || number.includes(keyword);
    });
  }, [query, students]);

  if (students.length === 0) {
    return <div className="py-8 text-sm text-slate-400">暂无学生，可使用右上角“添加学生”或 CSV 导入。</div>;
  }

  return (
    <div className="py-3">
      <div className="relative mb-4 max-w-sm">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          className="aiup-input w-full pl-9"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索学生姓名或学号"
          aria-label="搜索学生姓名或学号"
        />
      </div>

      {filteredStudents.length === 0 ? (
        <div className="py-8 text-sm text-slate-400">未找到匹配的学生</div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {filteredStudents.map((student, index) => (
            <div
              key={student.id || `${student.name}-${index}`}
              className="flex h-14 min-w-0 flex-col justify-center rounded-xl border border-slate-200 bg-white px-4"
              title={student.student_number ? `${student.name}（${student.student_number}）` : student.name}
            >
              <span className="truncate text-[15px] font-semibold leading-5 text-slate-800">
                {student.name}
              </span>
              {student.student_number && (
                <span className="truncate text-[11px] leading-4 text-slate-400">
                  {student.student_number}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
