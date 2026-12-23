import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, Users } from 'lucide-react';
import '../course-center/course-center.css';

type StudentClass = {
  id: string;
  name: string;
  student_count?: number;
  teaching_count?: number;
};

/** 学生端「我的班级」：只展示本人已加入的班级，并可进入该班课程。 */
export default function StudentMyClasses({
  onExit,
  onStudyClass,
  embedded = false,
}: {
  onExit?: () => void;
  onStudyClass: (classId: string, className: string) => void;
  embedded?: boolean;
}) {
  const [classes, setClasses] = useState<StudentClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/classes?page=1&pageSize=1000', { credentials: 'same-origin' });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || '班级列表加载失败');
      setClasses(Array.isArray(data?.data) ? data.data : Array.isArray(data?.classes) ? data.classes : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : '班级列表加载失败');
      setClasses([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div
      className="cc-root"
      style={
        embedded
          ? { minHeight: '100%', background: 'transparent', padding: '24px 28px 40px' }
          : { minHeight: '100vh', background: '#f6f8fb', padding: '18px 26px 60px' }
      }
    >
      {embedded ? (
        <div
          className="aiup-page-title-row"
          style={{ maxWidth: 1280, margin: '0 auto 20px', display: 'flex', alignItems: 'center', gap: 12 }}
        >
          {onExit && (
            <button type="button" className="cc-btn cc-btn-sm" onClick={onExit}>
              <ArrowLeft size={14} />
              返回首页
            </button>
          )}
          <h1
            className="aiup-page-title"
            style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: '-0.6px', lineHeight: 1.25 }}
          >
            我的班级
          </h1>
        </div>
      ) : (
        <div className="cc-toolbar" style={{ maxWidth: 1240, margin: '0 auto 18px' }}>
          <div className="cc-row">
            {onExit && (
              <button type="button" className="cc-btn cc-btn-sm" onClick={onExit}>
                <ArrowLeft size={14} />
                返回首页
              </button>
            )}
            <div style={{ fontSize: 20, fontWeight: 900 }}>我的班级</div>
          </div>
        </div>
      )}

      <div style={{ maxWidth: embedded ? 1280 : 1240, margin: '0 auto' }}>
        {loading ? (
          <div className="cc-empty">加载中…</div>
        ) : error ? (
          <div className="cc-empty">
            <div className="cc-empty-title">班级加载失败</div>
            <div>{error}</div>
          </div>
        ) : classes.length === 0 ? (
          <div className="cc-empty">
            <div className="cc-empty-title">暂未加入班级</div>
            <div>请等待老师导入学号，或使用老师提供的班级入口加入。</div>
          </div>
        ) : (
          <div className="cc-grid">
            {classes.map((cls) => (
              <article className="cc-card" key={cls.id}>
                <div className="cc-cover" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 40 }}>
                  🏫
                </div>
                <div className="cc-card-body">
                  <div className="cc-card-title" title={cls.name}>
                    {cls.name}
                  </div>
                  <div className="cc-card-meta" style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Users size={13} />
                      {cls.student_count ?? 0} 名同学
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <BookOpen size={13} />
                      {cls.teaching_count ?? 0} 门课程/案例
                    </span>
                  </div>
                  <div className="cc-card-actions">
                    <button
                      type="button"
                      className="cc-btn cc-btn-primary cc-btn-sm"
                      onClick={() => onStudyClass(cls.id, cls.name)}
                    >
                      查看班级课程
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
