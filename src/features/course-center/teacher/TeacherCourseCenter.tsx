import React, { useState } from 'react';
import '../course-center.css';
import TeacherCoursesAdmin from './TeacherCoursesAdmin';
import TeacherCasesAdmin from './TeacherCasesAdmin';
import { consumeCourseEditorRequest } from '../navigation';

/**
 * 教师端「课程资源」新内容库：视频课程 + 项目案例两个 Tab。
 * 进入具体资源编辑器后隐藏外层资源库标题与类型 Tab，使编辑器成为独立工作页。
 */
export default function TeacherCourseCenter({
  onEditorModeChange,
}: {
  onEditorModeChange?: (editing: boolean) => void;
} = {}) {
  const [deepLink] = useState(() => consumeCourseEditorRequest());
  const [tab, setTab] = useState<'courses' | 'cases'>(deepLink?.type === 'case' ? 'cases' : 'courses');
  const [editorActive, setEditorActive] = useState(Boolean(deepLink?.id));

  const handleEditorModeChange = (editing: boolean) => {
    setEditorActive(editing);
    onEditorModeChange?.(editing);
  };

  return (
    <div className="cc-root" style={{ padding: 0 }}>
      {!editorActive && (
        <div className="cc-tabs">
          <button className={'cc-tab' + (tab === 'courses' ? ' is-active' : '')} onClick={() => setTab('courses')}>
            视频课程
          </button>
          <button className={'cc-tab' + (tab === 'cases' ? ' is-active' : '')} onClick={() => setTab('cases')}>
            项目案例
          </button>
        </div>
      )}
      {tab === 'courses' ? (
        <TeacherCoursesAdmin
          initialEditingId={deepLink?.type === 'course' ? deepLink.id : null}
          onEditingChange={handleEditorModeChange}
        />
      ) : (
        <TeacherCasesAdmin
          initialEditingId={deepLink?.type === 'case' ? deepLink.id : null}
          onEditingChange={handleEditorModeChange}
        />
      )}
    </div>
  );
}
