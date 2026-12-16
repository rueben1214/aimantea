import React from 'react';
import '../course-center.css';
import { CoursePlayer, CaseRunner } from '../student/StudentLearnCenter';

/**
 * 教师端「查看」预览：全屏复用学生端学习界面。
 * 教师账号下的播放/案例进度会记在教师自己的会话上，不影响学生数据。
 */
export default function TeacherPreview(props: {
  kind: 'course' | 'case';
  id: string;
  onClose: () => void;
}) {
  return (
    <div
      className="cc-root"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2000,
        background: '#f6f8fb',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 5,
          background: 'rgba(246,248,251,.92)',
          backdropFilter: 'blur(6px)',
          borderBottom: '1px solid #eef0f3',
        }}
      >
        <div
          style={{
            maxWidth: 1240,
            margin: '0 auto',
            padding: '12px 26px',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <button className="cc-btn cc-btn-sm" onClick={props.onClose}>← 返回管理</button>
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              color: '#1664ff',
              background: '#eaf2ff',
              borderRadius: 999,
              padding: '4px 11px',
            }}
          >
            学生视角预览
          </span>
        </div>
      </div>
      <div style={{ maxWidth: 1240, margin: '0 auto', padding: '18px 26px 60px' }}>
        {props.kind === 'course' ? (
          <CoursePlayer courseId={props.id} teacherPreview />
        ) : (
          <CaseRunner caseId={props.id} teacherPreview />
        )}
      </div>
    </div>
  );
}
