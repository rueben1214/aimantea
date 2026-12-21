import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { AiupTeachingOverview } from './aiup/AiupTeachingOverview';
import TeacherAssignmentsPanel from '../course-center/teacher/TeacherAssignmentsPanel';
import AssignResourceDialog from '../course-center/teacher/AssignResourceDialog';

/**
 * 教师端「教学工作台」首页（AI-UP 风格完整版）。
 * 数据来自 AppDataContext；「开设课程」直接打开平台内置课程创建向导。
 */
export function Dashboard() {
  const [assignOpen, setAssignOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [statsRefreshKey, setStatsRefreshKey] = useState(0);

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">教学工作台</h1>
          <button
            type="button"
            className="aiup-btn aiup-btn-secondary"
            onClick={() => setAssignOpen(true)}
          >
            <Plus size={15} />
            开设课程
          </button>
        </div>

        <AiupTeachingOverview refreshKey={refreshKey + statsRefreshKey} />
        <TeacherAssignmentsPanel
          refreshKey={refreshKey}
          onMutated={() => setStatsRefreshKey((key) => key + 1)}
        />
      </div>

      <AssignResourceDialog
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        onAssigned={() => setRefreshKey((k) => k + 1)}
      />
    </div>
  );
}
