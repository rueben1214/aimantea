import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, ArrowRight, Info, Users, Plus } from 'lucide-react';
import { useAppData } from '../../../../context/AppDataContext';
import { AiupDrawer } from '../AiupDrawer';
import { ccApi } from '../../../course-center/api';
import AssignResourceDialog from '../../../course-center/teacher/AssignResourceDialog';
import TeacherPreview from '../../../course-center/teacher/TeacherPreview';
import { TeachingDrawer, type TeachingAssignment } from './TeachingDrawer';
import { TeachingWorkspace } from './TeachingWorkspace';

type ResourceType = 'course' | 'case';

type AssignmentRow = {
  id: string;
  resource_type: ResourceType;
  resource_id: string;
  class_id: string;
  class_name?: string | null;
  student_count?: number;
  assigned_by_name?: string | null;
  resource_title?: string | null;
  resource_status?: string | null;
  item_count?: number;
  teaching_current_order?: number | null;
  teaching_completed_orders?: string | null;
  teaching_status?: string | null;
  teaching_active_session_id?: string | null;
  teaching_last_started_at?: string | null;
  teaching_last_taught_at?: string | null;
  created_at: string;
};

type ResourceGroup = {
  key: string;
  resourceType: ResourceType;
  resourceId: string;
  title: string;
  status?: string | null;
  itemCount: number;
  assignments: AssignmentRow[];
  classIds: Set<string>;
};

type TypeFilter = 'all' | ResourceType;

const FILTERS: Array<{ key: TypeFilter; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'course', label: '视频课程' },
  { key: 'case', label: '项目案例' },
];

function formatTime(value: string): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * 开课备课：以「课程资源 → 教学班」推送记录为准。
 * 页面外壳、统计卡、筛选条、表格和右侧抽屉沿用原 AI-UP 样式。
 */
export function AiupPreparePage() {
  const { classes, addToast, setTeacherTab } = useAppData();
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<TypeFilter>('all');
  const [query, setQuery] = useState('');

  const [activeGroup, setActiveGroup] = useState<ResourceGroup | null>(null);
  const [checkedClassIds, setCheckedClassIds] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [preview, setPreview] = useState<{ type: ResourceType; id: string } | null>(null);
  const [teachingGroup, setTeachingGroup] = useState<ResourceGroup | null>(null);
  const [teachingAssignmentId, setTeachingAssignmentId] = useState<string | null>(null);

  const loadAssignments = useCallback(async (): Promise<AssignmentRow[]> => {
    setLoading(true);
    try {
      const qs = filter === 'all' ? '' : `?resourceType=${filter}`;
      const data = await ccApi.get(`/teacher/assignments${qs}`);
      const rows = Array.isArray(data.assignments) ? (data.assignments as AssignmentRow[]) : [];
      setAssignments(rows);
      return rows;
    } catch (error) {
      setAssignments([]);
      addToast(
        '已推送课程加载失败',
        error instanceof Error ? error.message : '请稍后重试。',
        'error',
      );
      return [];
    } finally {
      setLoading(false);
    }
    // addToast 由全局 Context 提供，页面只需在筛选条件变化时重新拉取。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  useEffect(() => {
    void loadAssignments();
  }, [loadAssignments]);

  const classNameById = useMemo(() => {
    const map = new Map<string, string>();
    classes.forEach((c) => map.set(c.id, c.name));
    assignments.forEach((a) => {
      if (a.class_id && a.class_name) map.set(a.class_id, a.class_name);
    });
    return map;
  }, [classes, assignments]);

  const groups = useMemo<ResourceGroup[]>(() => {
    const map = new Map<string, ResourceGroup>();

    assignments.forEach((a) => {
      const key = `${a.resource_type}:${a.resource_id}`;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          resourceType: a.resource_type,
          resourceId: a.resource_id,
          title: a.resource_title || '内容已删除',
          status: a.resource_status,
          itemCount: Number(a.item_count || 0),
          assignments: [],
          classIds: new Set<string>(),
        };
        map.set(key, group);
      }
      group.assignments.push(a);
      group.classIds.add(a.class_id);
      // 同一资源的冗余字段理论上一致；保留最新非空值，避免旧记录缺字段。
      if (!group.title || group.title === '内容已删除') {
        group.title = a.resource_title || group.title;
      }
      if (!group.status && a.resource_status) group.status = a.resource_status;
      if (!group.itemCount && a.item_count) group.itemCount = Number(a.item_count);
    });

    return [...map.values()].sort((x, y) => {
      const tx = Math.max(...x.assignments.map((a) => new Date(a.created_at).getTime() || 0));
      const ty = Math.max(...y.assignments.map((a) => new Date(a.created_at).getTime() || 0));
      return ty - tx;
    });
  }, [assignments]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) => {
      if (g.title.toLowerCase().includes(q)) return true;
      return g.assignments.some((a) => (a.class_name || '').toLowerCase().includes(q));
    });
  }, [groups, query]);

  const uniqueClassCount = useMemo(() => {
    const ids = new Set<string>();
    assignments.forEach((a) => ids.add(a.class_id));
    return ids.size;
  }, [assignments]);

  const totalStudentCount = useMemo(
    () => assignments.reduce((sum, a) => sum + Number(a.student_count || 0), 0),
    [assignments],
  );

  const openClassDrawer = (group: ResourceGroup) => {
    setActiveGroup(group);
    setCheckedClassIds(new Set(group.classIds));
  };

  const openAssignmentSettingsFromTeaching = () => {
    if (!teachingGroup) return;
    openClassDrawer(teachingGroup);
    setTeachingGroup(null);
  };

  const startTeaching = (assignment: TeachingAssignment) => {
    setTeachingAssignmentId(assignment.id);
    setTeachingGroup(null);
  };

  const toggleClass = (classId: string) => {
    setCheckedClassIds((prev) => {
      const next = new Set(prev);
      if (next.has(classId)) next.delete(classId);
      else next.add(classId);
      return next;
    });
  };

  const openStudentPreview = (group: ResourceGroup) => {
    if (!group.resourceId || group.title === '内容已删除') return;
    setPreview({ type: group.resourceType, id: group.resourceId });
  };

  const drawerClassOptions = useMemo(() => {
    if (!activeGroup) return [];
    const known = new Map<string, { id: string; name: string; studentCount: number }>();

    classes.forEach((c) => {
      known.set(c.id, { id: c.id, name: c.name, studentCount: Number(c.student_count || 0) });
    });

    activeGroup.assignments.forEach((a) => {
      if (!known.has(a.class_id)) {
        known.set(a.class_id, {
          id: a.class_id,
          name: a.class_name || a.class_id,
          studentCount: Number(a.student_count || 0),
        });
      }
    });

    return [...known.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  }, [activeGroup, classes]);

  const saveClasses = async () => {
    if (!activeGroup || saving) return;

    const assignmentByClass = new Map(
      activeGroup.assignments.map((a) => [a.class_id, a]),
    );
    const existingClassIds = new Set(assignmentByClass.keys());
    const toAdd = [...checkedClassIds].filter((id) => !existingClassIds.has(id));
    const toRemove = [...existingClassIds].filter((id) => !checkedClassIds.has(id));

    if (toAdd.length === 0 && toRemove.length === 0) {
      addToast('开课班级', '班级选择没有变化。', 'info');
      setActiveGroup(null);
      return;
    }

    setSaving(true);
    const failures: string[] = [];
    let addedCount = 0;
    let removedCount = 0;

    try {
      for (const classId of toAdd) {
        try {
          await ccApi.post('/teacher/assignments', {
            resourceType: activeGroup.resourceType,
            resourceId: activeGroup.resourceId,
            classId,
          });
          addedCount += 1;
        } catch (error) {
          const name = classNameById.get(classId) || classId;
          failures.push(`${name}：${error instanceof Error ? error.message : '推送失败'}`);
        }
      }

      for (const classId of toRemove) {
        const assignment = assignmentByClass.get(classId);
        if (!assignment) continue;
        try {
          await ccApi.del(`/teacher/assignments/${assignment.id}`);
          removedCount += 1;
        } catch (error) {
          const name = classNameById.get(classId) || classId;
          failures.push(`${name}：${error instanceof Error ? error.message : '移除失败'}`);
        }
      }

      const latestRows = await loadAssignments();

      if (failures.length > 0) {
        addToast('部分班级未保存', failures.join('；'), 'error');
        // 重新加载后保留抽屉，让勾选状态与服务端真实关系一致。
        const refreshedAssignments = latestRows.filter(
          (a) => a.resource_type === activeGroup.resourceType && a.resource_id === activeGroup.resourceId,
        );
        if (refreshedAssignments.length > 0) {
          const classIds = new Set(refreshedAssignments.map((a) => a.class_id));
          setActiveGroup({ ...activeGroup, assignments: refreshedAssignments, classIds });
          setCheckedClassIds(classIds);
        }
      } else {
        const parts: string[] = [];
        if (addedCount > 0) parts.push(`推送 ${addedCount} 个班`);
        if (removedCount > 0) parts.push(`移除 ${removedCount} 个班`);
        addToast('开课班级已更新', parts.join('，') || '已保存', 'success');
        setActiveGroup(null);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">开课备课</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="aiup-btn aiup-btn-secondary"
              onClick={() => setAssignOpen(true)}
            >
              <Plus size={15} />
              开设课程
            </button>
            <button type="button" className="aiup-btn aiup-btn-secondary" onClick={() => setTeacherTab('resources')}>
              查看课程资源
              <ArrowRight size={14} />
            </button>
          </div>
        </div>

        <div className="aiup-statgrid" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
          <div className="aiup-statcard">
            <span className="aiup-statcard-num">{groups.length}</span>
            <span className="aiup-statcard-label">已推送内容</span>
          </div>
          <div className="aiup-statcard">
            <span className="aiup-statcard-num">{uniqueClassCount}</span>
            <span className="aiup-statcard-label">覆盖教学班</span>
          </div>
          <div className="aiup-statcard">
            <span className="aiup-statcard-num">{totalStudentCount}</span>
            <span className="aiup-statcard-label">班级学生人次</span>
          </div>
        </div>

        <div className="aiup-page-head">
          <div className="aiup-segments">
            {FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`aiup-seg${filter === item.key ? ' on' : ''}`}
                onClick={() => setFilter(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="aiup-search-wrap">
            <span className="aiup-search-icon">
              <Search size={16} />
            </span>
            <input
              className="aiup-input"
              placeholder="搜索课程、案例或开课班级"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="搜索已推送课程"
            />
          </div>
        </div>

        <div className="aiup-card aiup-table-wrap" style={{ padding: 0 }}>
          <table className="aiup-table" style={{ minWidth: 900 }}>
            <thead>
              <tr>
                <th>课程资源</th>
                <th>课程内容</th>
                <th>开课班级</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 40, color: 'var(--text-subtle)' }}>
                    加载中…
                  </td>
                </tr>
              ) : filteredGroups.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 40, color: 'var(--text-subtle)' }}>
                    暂无已推送课程，请到「课程教学」点击「开设课程」。
                  </td>
                </tr>
              ) : (
                filteredGroups.map((group) => {
                  const classNames = group.assignments
                    .map((a) => a.class_name || classNameById.get(a.class_id) || '未知班级')
                    .filter(Boolean);
                  const visibleClassNames = classNames.slice(0, 3).join('、');
                  const moreCount = classNames.length - 3;
                  const withdrawn = group.status && group.status !== 'published';
                  const deleted = !group.resourceId || group.title === '内容已删除';

                  return (
                    <tr key={group.key}>
                      <td style={{ fontWeight: 700, minWidth: 220 }}>
                        <span style={{ marginRight: 8 }}>{group.resourceType === 'course' ? '🎬' : '🧩'}</span>
                        {group.title}
                        <div style={{ color: '#94a0b0', fontWeight: 500, fontSize: 12, marginTop: 3 }}>
                          {group.resourceType === 'course' ? '视频课程' : '项目案例'}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontSize: 12.5, color: '#59616e' }}>
                          {group.itemCount > 0
                            ? `${group.itemCount} ${group.resourceType === 'course' ? '个课时' : '个步骤'}`
                            : '内容编排待完善'}
                        </div>
                        <button
                          type="button"
                          className="aiup-btn aiup-btn-link"
                          style={{ paddingLeft: 0 }}
                          disabled={deleted}
                          onClick={() => openStudentPreview(group)}
                        >
                          查看课程内容
                        </button>
                      </td>
                      <td style={{ fontSize: 12.5, maxWidth: 280 }}>
                        <span style={{ color: '#1d2129', fontWeight: 600 }}>
                          {visibleClassNames || '尚未分配班级'}
                          {moreCount > 0 ? ` 等 ${classNames.length} 个班` : ''}
                        </span>
                        <div style={{ color: '#94a0b0', marginTop: 3 }}>
                          <Users size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                          {group.assignments.reduce((sum, a) => sum + Number(a.student_count || 0), 0)} 名学生人次
                        </div>
                      </td>
                      <td>
                        {withdrawn ? (
                          <>
                            <span className="aiup-badge aiup-badge-gray">已撤回发布</span>
                            <div style={{ fontSize: 11.5, color: '#94a0b0', marginTop: 4 }}>学生端暂不可学</div>
                          </>
                        ) : (
                          <>
                            <span className="aiup-badge aiup-badge-green">已推送</span>
                            <div style={{ fontSize: 11.5, color: '#94a0b0', marginTop: 4 }}>
                              {group.classIds.size} 个班
                            </div>
                          </>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                          <button
                            type="button"
                            className="aiup-btn aiup-btn-link"
                            style={{ padding: 0, fontWeight: 800 }}
                            onClick={() => setTeachingGroup(group)}
                          >
                            按班上课
                          </button>
                          <button
                            type="button"
                            className="aiup-btn aiup-btn-link"
                            style={{ padding: 0, color: '#8a94a6' }}
                            onClick={() => openClassDrawer(group)}
                          >
                            推送班级设置
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AiupDrawer
        open={Boolean(activeGroup)}
        title={activeGroup ? `${activeGroup.title} · 开课班级` : '开课班级'}
        onClose={() => (saving ? undefined : setActiveGroup(null))}
        footer={
          <>
            <span className="aiup-drawer-foot-info">
              已选 {checkedClassIds.size} 个班
            </span>
            <button
              type="button"
              className="aiup-btn aiup-btn-primary"
              disabled={saving}
              onClick={() => void saveClasses()}
            >
              {saving ? '保存中…' : '保存班级设置'}
            </button>
          </>
        }
      >
        <div className="aiup-drawer-rule">
          勾选的班级可以学习该内容；取消勾选会立即移除该班访问权限，学生历史学习进度会保留，重新推送后可继续查看。
        </div>

        {drawerClassOptions.length === 0 ? (
          <div className="aiup-drawer-warn">
            <Info size={15} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>暂无可选班级。请先到「我的班级」创建教学班并添加学生。</span>
          </div>
        ) : (
          <div className="aiup-check-list">
            {drawerClassOptions.map((c) => {
              const on = checkedClassIds.has(c.id);
              return (
                <label key={c.id} className={`aiup-check${on ? ' on' : ''}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    disabled={saving}
                    onChange={() => toggleClass(c.id)}
                  />
                  <span className="aiup-check-name">{c.name}</span>
                  <span className="aiup-check-count">{c.studentCount} 人</span>
                </label>
              );
            })}
          </div>
        )}

        <div className="aiup-drawer-note">
          <span>数据来源：课程班级推送记录</span>
          <span>最近更新：{activeGroup?.assignments[0] ? formatTime(activeGroup.assignments[0].created_at) : '—'}</span>
        </div>
      </AiupDrawer>

      <TeachingDrawer
        open={Boolean(teachingGroup)}
        group={teachingGroup}
        onClose={() => setTeachingGroup(null)}
        onTeach={startTeaching}
        onEditAssignments={openAssignmentSettingsFromTeaching}
        onChanged={() => void loadAssignments()}
      />

      <AssignResourceDialog
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        onAssigned={() => {
          void loadAssignments();
        }}
      />

      {teachingAssignmentId && (
        <TeachingWorkspace
          assignmentId={teachingAssignmentId}
          onClose={() => setTeachingAssignmentId(null)}
          onChanged={() => void loadAssignments()}
        />
      )}

      {preview && (
        <TeacherPreview
          kind={preview.type}
          id={preview.id}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}
