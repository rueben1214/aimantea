import React, { useState } from 'react';
import TeacherCourseCenter from '../../../course-center/teacher/TeacherCourseCenter';
import { peekCourseEditorRequest } from '../../../course-center/navigation';

/**
 * 课程资源（AI-UP 风格外壳）。
 *
 * 2026-12 课程中心改版：这里替换为「视频课程 + 项目案例」内容库，
 * 支持教师上传媒体、手工编排步骤并发布给学生。
 * 旧教案/白板编辑器代码与 lessons 数据保留，仅不再从本页提供入口。
 */
export function AiupResourcesPage() {
  const [editorActive, setEditorActive] = useState(() => Boolean(peekCourseEditorRequest()?.id));

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        {!editorActive && (
          <div className="aiup-page-title-row">
            <h1 className="aiup-page-title">课程资源</h1>
          </div>
        )}
        <TeacherCourseCenter onEditorModeChange={setEditorActive} />
      </div>
    </div>
  );
}
