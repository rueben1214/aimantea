import React, { useEffect, useState } from 'react';
import { CalendarDays, ChevronDown, ChevronUp, Clock3, Play, Settings2, Users } from 'lucide-react';
import { AiupDrawer } from '../AiupDrawer';
import { ccApi } from '../../../course-center/api';

export type TeachingResourceType = 'course' | 'case';

export interface TeachingAssignment {
  id: string;
  resource_type: TeachingResourceType;
  resource_id: string;
  class_id: string;
  class_name?: string | null;
  student_count?: number;
  item_count?: number;
  teaching_current_order?: number | null;
  teaching_completed_orders?: string | null;
  teaching_status?: string | null;
  teaching_active_session_id?: string | null;
  teaching_last_started_at?: string | null;
  teaching_last_taught_at?: string | null;
}

export interface TeachingResourceGroup {
  title: string;
  resourceType: TeachingResourceType;
  assignments: TeachingAssignment[];
}

interface TeachingItem {
  id: string;
  order: number;
  title: string;
  kind: 'lesson' | 'step';
}

interface TeachingSession {
  id: string;
  startOrder: number;
  currentOrder: number;
  endOrder: number | null;
  startedAt: string;
  endedAt: string | null;
  durationSec: number | null;
  status: 'active' | 'ended' | 'interrupted';
  note?: string | null;
}

interface TeachingDetail {
  items: TeachingItem[];
  state: {
    currentOrder: number;
    completedOrders: number[];
    completedCount: number;
    totalCount: number;
    status: string;
  } | null;
  sessions: TeachingSession[];
}

function parseCompleted(value?: string | null): number[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(Number).filter((n) => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
}

function formatDateTime(value?: string | null): string {
  if (!value) return '尚未上课';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return `${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes(),
  ).padStart(2, '0')}`;
}

function formatDuration(sec?: number | null): string {
  if (!sec || sec <= 0) return '';
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} 分钟`;
  return `${Math.floor(m / 60)}小时${m % 60 ? `${m % 60}分` : ''}`;
}

function progressOf(a: TeachingAssignment): { current: number; completed: number; total: number } {
  const total = Number(a.item_count || 0);
  const completed = parseCompleted(a.teaching_completed_orders).filter((n) => n <= total).length;
  const current = Math.min(Math.max(Number(a.teaching_current_order || 1), 1), Math.max(total, 1));
  return { current, completed, total };
}

export function TeachingDrawer(props: {
  open: boolean;
  group: TeachingResourceGroup | null;
  onClose: () => void;
  onTeach: (assignment: TeachingAssignment) => void;
  onEditAssignments: () => void;
  onChanged: () => void;
}) {
  const { open, group, onClose, onTeach, onEditAssignments, onChanged } = props;
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, TeachingDetail>>({});
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setExpandedId(null);
      setError(null);
    }
  }, [open, group?.title]);

  const loadDetail = async (assignmentId: string) => {
    setLoadingId(assignmentId);
    setError(null);
    try {
      const data = await ccApi.get<TeachingDetail>(`/teacher/assignments/${assignmentId}/teaching`);
      setDetails((prev) => ({ ...prev, [assignmentId]: data }));
    } catch (e) {
      setError(e instanceof Error ? e.message : '上课记录加载失败');
    } finally {
      setLoadingId(null);
    }
  };

  const toggleHistory = async (assignment: TeachingAssignment) => {
    if (expandedId === assignment.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(assignment.id);
    if (!details[assignment.id]) await loadDetail(assignment.id);
  };

  const saveCurrentOrder = async (assignment: TeachingAssignment, order: number) => {
    setSavingOrderId(assignment.id);
    setError(null);
    try {
      await ccApi.put('/teacher/teaching-state', {
        assignmentId: assignment.id,
        currentOrder: order,
      });
      await loadDetail(assignment.id);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : '课时修正失败');
    } finally {
      setSavingOrderId(null);
    }
  };

  return (
    <AiupDrawer
      open={open}
      title={group ? `${group.title} · 按班上课` : '按班上课'}
      onClose={onClose}
      footer={
        <button type="button" className="aiup-btn aiup-btn-secondary" onClick={onEditAssignments}>
          <Settings2 size={14} />
          推送班级设置
        </button>
      }
    >
      <div className="aiup-drawer-rule">
        每个班级独立记录当前课时和每次上课时间。移出推送不会删除这里的授课历史。
      </div>

      {error && (
        <div className="aiup-drawer-warn" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {group?.assignments.map((a) => {
          const p = progressOf(a);
          const percent = p.total ? Math.round((p.completed / p.total) * 100) : 0;
          const active = Boolean(a.teaching_active_session_id) || a.teaching_status === 'in_session';
          const expanded = expandedId === a.id;
          const detail = details[a.id];

          return (
            <div
              key={a.id}
              style={{
                border: '1px solid #e8edf4',
                borderRadius: 14,
                padding: '14px 15px',
                background: '#fff',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 800, color: '#1d2129', fontSize: 14 }}>
                    {a.class_name || '未知班级'}
                  </div>
                  <div style={{ color: '#8a94a6', fontSize: 12, marginTop: 3 }}>
                    <Users size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                    {a.student_count || 0} 名学生
                  </div>
                </div>
                {active ? (
                  <span className="aiup-badge aiup-badge-green">上课中</span>
                ) : a.teaching_status === 'completed' ? (
                  <span className="aiup-badge aiup-badge-gray">已完成</span>
                ) : p.completed > 0 ? (
                  <span className="aiup-badge" style={{ background: '#eef4ff', color: '#245bdb' }}>
                    进行中
                  </span>
                ) : (
                  <span className="aiup-badge aiup-badge-gray">未开始</span>
                )}
              </div>

              <div style={{ marginTop: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: '#4e5969' }}>
                  <span>
                    {p.total > 0
                      ? `当前第 ${Math.min(p.current, p.total)} / ${p.total} ${
                          group.resourceType === 'course' ? '课时' : '步骤'
                        }`
                      : '内容待完善'}
                  </span>
                  <span>{percent}%</span>
                </div>
                <div style={{ height: 7, borderRadius: 999, background: '#eef2f7', marginTop: 7, overflow: 'hidden' }}>
                  <div style={{ width: `${percent}%`, height: '100%', background: '#2f6fed', borderRadius: 999 }} />
                </div>
                <div style={{ color: '#98a2b3', fontSize: 11.5, marginTop: 7 }}>
                  <Clock3 size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
                  上次上课：{formatDateTime(a.teaching_last_taught_at || a.teaching_last_started_at)}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="aiup-btn aiup-btn-primary"
                  disabled={p.total === 0}
                  onClick={() => onTeach(a)}
                >
                  <Play size={14} />
                  {active ? '继续上课' : p.completed > 0 ? '继续授课' : '开始上课'}
                </button>
                <button
                  type="button"
                  className="aiup-btn aiup-btn-secondary"
                  onClick={() => void toggleHistory(a)}
                >
                  <CalendarDays size={14} />
                  上课记录
                  {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>
              </div>

              {expanded && (
                <div style={{ marginTop: 13, borderTop: '1px dashed #e5eaf2', paddingTop: 12 }}>
                  {loadingId === a.id && <div style={{ color: '#8a94a6', fontSize: 13 }}>加载中…</div>}

                  {!loadingId && detail && (
                    <>
                      <label
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          fontSize: 12.5,
                          color: '#4e5969',
                          marginBottom: 10,
                        }}
                      >
                        修正当前进度
                        <select
                          className="aiup-input"
                          style={{ width: 'auto', padding: '6px 10px' }}
                          value={detail.state?.currentOrder || 1}
                          disabled={savingOrderId === a.id || detail.items.length === 0}
                          onChange={(e) => void saveCurrentOrder(a, Number(e.target.value))}
                        >
                          {detail.items.map((item) => (
                            <option key={item.id} value={item.order}>
                              第 {item.order} {item.kind === 'lesson' ? '课时' : '步'} · {item.title}
                            </option>
                          ))}
                        </select>
                        {savingOrderId === a.id && <span>保存中…</span>}
                      </label>

                      {detail.sessions.length === 0 ? (
                        <div style={{ color: '#98a2b3', fontSize: 12.5 }}>还没有实际上课记录。</div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {detail.sessions.slice(0, 8).map((s) => (
                            <div
                              key={s.id}
                              style={{
                                background: '#f7f9fc',
                                borderRadius: 10,
                                padding: '9px 11px',
                                fontSize: 12.5,
                                color: '#4e5969',
                              }}
                            >
                              <div style={{ fontWeight: 700, color: '#1d2129' }}>
                                {formatDateTime(s.startedAt)}
                                {s.status === 'active' && (
                                  <span style={{ color: '#15803d', marginLeft: 8 }}>进行中</span>
                                )}
                              </div>
                              <div style={{ marginTop: 3 }}>
                                第 {s.startOrder}
                                {s.endOrder && s.endOrder !== s.startOrder ? `–${s.endOrder}` : ''}{' '}
                                {group.resourceType === 'course' ? '课时' : '步骤'}
                                {s.durationSec ? ` · ${formatDuration(s.durationSec)}` : ''}
                              </div>
                              {s.note && <div style={{ marginTop: 4, color: '#667085' }}>备注：{s.note}</div>}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </AiupDrawer>
  );
}
