import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Filter, Trash2, Users, X } from 'lucide-react';
import { ccApi } from '../api';
import TeacherPreview from './TeacherPreview';
import './../course-center.css';

type Assignment = {
  id: string;
  resource_type: 'course' | 'case';
  resource_id: string;
  class_id: string;
  class_name?: string | null;
  student_count?: number;
  assigned_by_name?: string | null;
  resource_title?: string | null;
  resource_status?: string | null;
  item_count?: number;
  created_at: string;
};

function formatTime(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** 课程教学首页下方的“已推送课程/案例”列表。 */
export default function TeacherAssignmentsPanel({
  refreshKey = 0,
  onMutated,
}: {
  refreshKey?: number;
  onMutated?: () => void;
}) {
  const [items, setItems] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'course' | 'case'>('all');
  const [courseFilter, setCourseFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [preview, setPreview] = useState<{ type: 'course' | 'case'; id: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = filter === 'all' ? '' : `?resourceType=${filter}`;
      const d = await ccApi.get(`/teacher/assignments${qs}`);
      setItems(d.assignments || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : '已推送内容加载失败');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  useEffect(() => {
    setCourseFilter('all');
    setClassFilter('all');
  }, [filter]);

  const courseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      const key = `${item.resource_type}:${item.resource_id}`;
      if (!map.has(key)) {
        const typeLabel = item.resource_type === 'course' ? '视频课程' : '项目案例';
        map.set(key, `${item.resource_title || '内容已删除'}（${typeLabel}）`);
      }
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [items]);

  const classOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of items) {
      if (!map.has(item.class_id)) {
        map.set(item.class_id, item.class_name || '未知班级');
      }
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [items]);

  const visibleItems = useMemo(() => {
    return items.filter((item) => {
      if (courseFilter !== 'all' && `${item.resource_type}:${item.resource_id}` !== courseFilter) {
        return false;
      }
      if (classFilter !== 'all' && item.class_id !== classFilter) {
        return false;
      }
      return true;
    });
  }, [items, courseFilter, classFilter]);

  const hasAdvancedFilter = courseFilter !== 'all' || classFilter !== 'all';

  const remove = async (a: Assignment) => {
    if (!window.confirm(`确定将「${a.resource_title || '该内容'}」从班级「${a.class_name || ''}」移除吗？\n移除后学生将不能继续访问，历史学习进度会保留。`)) return;
    try {
      await ccApi.del(`/teacher/assignments/${a.id}`);
      await load();
      onMutated?.();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : '移除失败');
    }
  };

  return (
    <section className="aiup-card" style={{ padding: '22px 24px' }}>
      <div className="aiup-page-title-row" style={{ marginBottom: 16 }}>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 900, margin: 0 }}>已推送的课程</h2>
          <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 5 }}>
            按教学班查看已开通的视频课程与项目案例；新加入班级的学生自动获得访问权限。
          </div>
        </div>
        <div className="cc-root">
          <div className="cc-tabs" style={{ marginBottom: 0, borderBottom: 'none' }}>
            {([
              ['all', '全部'],
              ['course', '视频课程'],
              ['case', '项目案例'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={'cc-tab' + (filter === key ? ' is-active' : '')}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="cc-root">
        {error && <div className="cc-assign-error" style={{ marginBottom: 12 }}>{error}</div>}

        {!loading && items.length > 0 && (
          <div
            className="cc-row"
            style={{ marginBottom: 14, alignItems: 'flex-end', gap: 12 }}
          >
            <label style={{ width: 260, maxWidth: '100%' }}>
              <span
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  marginBottom: 6,
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#4e5969',
                }}
              >
                <Filter size={13} />
                按课程筛选
              </span>
              <select
                className="cc-select"
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                aria-label="按课程筛选"
              >
                <option value="all">全部课程 / 案例</option>
                {courseOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ width: 220, maxWidth: '100%' }}>
              <span
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  marginBottom: 6,
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#4e5969',
                }}
              >
                <Users size={13} />
                按班级筛选
              </span>
              <select
                className="cc-select"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                aria-label="按班级筛选"
              >
                <option value="all">全部班级</option>
                {classOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            {hasAdvancedFilter && (
              <button
                type="button"
                className="cc-btn cc-btn-sm"
                onClick={() => {
                  setCourseFilter('all');
                  setClassFilter('all');
                }}
              >
                <X size={13} />
                清除筛选
              </button>
            )}

            <div className="cc-spacer" />
            <small style={{ color: '#86909c', paddingBottom: 9 }}>
              显示 {visibleItems.length} / {items.length} 条
            </small>
          </div>
        )}

        {loading ? (
          <div className="cc-empty">加载中…</div>
        ) : items.length === 0 ? (
          <div className="cc-empty">
            <div className="cc-empty-title">还没有推送记录</div>
            <div>点击右上角「开设课程」，选择课程资源和教学班后推送给学生。</div>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="cc-empty">
            <div className="cc-empty-title">没有符合筛选条件的推送记录</div>
            <div>可以清除课程或班级筛选后查看全部记录。</div>
            {hasAdvancedFilter && (
              <button
                type="button"
                className="cc-btn cc-btn-sm"
                style={{ marginTop: 12 }}
                onClick={() => {
                  setCourseFilter('all');
                  setClassFilter('all');
                }}
              >
                清除筛选
              </button>
            )}
          </div>
        ) : (
          <div className="cc-push-table-wrap">
            <table className="cc-push-table">
              <thead>
                <tr>
                  <th>课程 / 案例</th>
                  <th>推送班级</th>
                  <th>推送时间</th>
                  <th style={{ textAlign: 'right' }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div className="cc-push-resource">
                        <span className="cc-push-resource-icon">
                          {a.resource_type === 'course' ? '🎬' : '🧩'}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <strong>{a.resource_title || '内容已删除'}</strong>
                          <small>
                            {a.resource_type === 'course' ? '视频课程' : '项目案例'}
                            {' · '}
                            {a.item_count || 0}
                            {a.resource_type === 'course' ? ' 课时' : ' 步骤'}
                            {a.resource_status && a.resource_status !== 'published' ? ' · 已撤回发布' : ''}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 700 }}>{a.class_name || '未知班级'}</div>
                      <small style={{ color: '#86909c' }}>
                        <Users size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                        {a.student_count ?? 0} 名学生
                      </small>
                    </td>
                    <td>
                      <div>{formatTime(a.created_at)}</div>
                      {a.assigned_by_name && (
                        <small style={{ color: '#86909c' }}>操作人：{a.assigned_by_name}</small>
                      )}
                    </td>
                    <td>
                      <div className="cc-push-actions">
                        <button
                          type="button"
                          className="cc-btn cc-btn-sm"
                          disabled={!a.resource_id || a.resource_status !== 'published'}
                          onClick={() => setPreview({ type: a.resource_type, id: a.resource_id })}
                        >
                          <Eye size={13} /> 学生视角
                        </button>
                        <button
                          type="button"
                          className="cc-btn cc-btn-sm cc-btn-danger"
                          onClick={() => void remove(a)}
                        >
                          <Trash2 size={13} /> 移除
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {preview && (
          <TeacherPreview
            kind={preview.type}
            id={preview.id}
            onClose={() => setPreview(null)}
          />
        )}
      </div>
    </section>
  );
}
