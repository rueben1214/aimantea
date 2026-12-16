import React, { useState } from 'react';
import '../course-center.css';
import TeacherCoursesAdmin from './TeacherCoursesAdmin';
import TeacherCasesAdmin from './TeacherCasesAdmin';

/**
 * 教师端「课程资源」新内容库：视频课程 + 项目案例两个 Tab。
 * 旧教案编辑器代码与数据保留，仅移除导航入口。
 */
export default function TeacherCourseCenter() {
  const [tab, setTab] = useState<'courses' | 'cases'>('courses');
  return (
    <div className="cc-root" style={{ padding: '4px 2px 40px' }}>
      <div className="cc-tabs">
        <button className={'cc-tab' + (tab === 'courses' ? ' is-active' : '')} onClick={() => setTab('courses')}>
          视频课程
        </button>
        <button className={'cc-tab' + (tab === 'cases' ? ' is-active' : '')} onClick={() => setTab('cases')}>
          项目案例
        </button>
      </div>
      {tab === 'courses' ? <TeacherCoursesAdmin /> : <TeacherCasesAdmin />}
    </div>
  );
}
