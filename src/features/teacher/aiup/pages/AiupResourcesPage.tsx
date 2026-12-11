import React from 'react';
import { BookMarked, ArrowRight } from 'lucide-react';
import { useAppData } from '../../../../context/AppDataContext';
import { useAppStore } from '../../../../store/appStore';

function setText(mode?: string | null): string {
  if (mode === 'xuean') return '学案学习';
  if (mode === 'whiteboard' || !mode) return '白板';
  return String(mode);
}

/**
 * 课程资源：展示当前教师可见的全部课程，点击「查看课程」直接进入该课程的编辑页。
 * 编辑器由 CourseManagement 内嵌渲染（teacherTab=courses + courseEditingLessonId），
 * 因此这里同时设置 tab、选中课程与编辑态。
 */
export function AiupResourcesPage() {
  const { lessons, onViewCourse, setTeacherTab, addToast } = useAppData();
  const setCourseEditingLessonId = useAppStore((s) => s.setCourseEditingLessonId);

  const openCourseEditor = (lessonId: string) => {
    onViewCourse(lessonId);
    setCourseEditingLessonId(lessonId);
    setTeacherTab('courses');
  };

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">课程资源</h1>
          <span className="aiup-sync-note" style={{ textAlign: 'right' }}>
            共 {lessons.length} 门课程
          </span>
        </div>

        <div className="aiup-card" style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: 20 }}>
          {lessons.length === 0 ? (
            <div className="aiup-empty">
              <BookMarked size={40} />
              <span className="aiup-empty-text">还没有课程，去「开课备课」或「课程管理」添加</span>
            </div>
          ) : (
            lessons.map((lesson) => (
              <div
                key={lesson.id}
                className="aiup-card-flat"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 18,
                  padding: '16px 18px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, minWidth: 0 }}>
                  <div
                    style={{
                      width: 46,
                      height: 46,
                      borderRadius: 10,
                      background: 'linear-gradient(135deg,#eaf2fe,#d7e7ff)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#1664ff',
                      flexShrink: 0,
                    }}
                  >
                    <BookMarked size={20} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div className="aiup-ccard-meta">
                      <span className="aiup-badge aiup-badge-blue" style={{ marginRight: 8 }}>
                        {setText(lesson.delivery_mode)}
                      </span>
                      专业制作 · 暂无时长
                    </div>
                    <div className="aiup-ccard-title" style={{ fontSize: 15, marginTop: 4 }} title={lesson.title}>
                      {lesson.title}
                    </div>
                    <div className="aiup-ccard-sub" style={{ marginTop: 4 }}>
                      {setText(lesson.delivery_mode)}课程
                    </div>
                    <div className="aiup-ccard-class" style={{ marginTop: 2 }}>
                      {lesson.enrollment_count ? `${lesson.enrollment_count} 名学生参与` : '暂无学生参与'} ·{' '}
                      {setText(lesson.delivery_mode)}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="aiup-btn aiup-btn-secondary"
                  style={{ flexShrink: 0 }}
                  onClick={() => openCourseEditor(lesson.id)}
                >
                  查看课程
                  <ArrowRight size={14} />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="aiup-sync-note" style={{ textAlign: 'left' }}>
          <button
            type="button"
            className="aiup-btn aiup-btn-link"
            onClick={() => addToast('课程资源库', '资源库导入尚未接入，当前为静态占位。', 'info')}
          >
            导入更多课程资源
          </button>
        </div>
      </div>
    </div>
  );
}
