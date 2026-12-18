import React, { useState } from 'react';
import '../course-center.css';
import TeacherCoursesAdmin from './TeacherCoursesAdmin';
import TeacherCasesAdmin from './TeacherCasesAdmin';
import { consumeCourseEditorRequest } from '../navigation';

/**
 * 教师端「课程资源」新内容库：视频课程 + 项目案例两个 Tab。
 * 旧教案编辑器代码与数据保留，仅移除导航入口。
 */
export default function TeacherCourseCenter() {
  const [deepLink] = useState(() => consumeCourseEditorRequest());
  const [tab, setTab] = useState<'courses' | 'cases'>(deepLink?.type === 'case' ? 'cases' : 'courses');

  return (
    <div className="cc-root" style={{ padding: 0 }}>
      <div className="cc-tabs">
        <button className={'cc-tab' + (tab === 'courses' ? ' is-active' : '')} onClick={() => setTab('courses')}>
          视频课程
        </button>
        <button className={'cc-tab' + (tab === 'cases' ? ' is-active' : '')} onClick={() => setTab('cases')}>
          项目案例
        </button>
      </div>
      {tab === 'courses' ? (
        <TeacherCoursesAdmin initialEditingId={deepLink?.type === 'course' ? deepLink.id : null} />
      ) : (
        <TeacherCasesAdmin initialEditingId={deepLink?.type === 'case' ? deepLink.id : null} />
      )}
    </div>
  );
}
