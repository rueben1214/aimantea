import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Flag,
  Users,
} from 'lucide-react';
import { ccApi } from '../../../course-center/api';
import { CoursePlayer, CaseRunner } from '../../../course-center/student/StudentLearnCenter';

type ResourceType = 'course' | 'case';

interface TeachingItem {
  id: string;
  order: number;
  title: string;
  kind: 'lesson' | 'step';
}

interface TeachingState {
  currentOrder: number;
  completedOrders: number[];
  completedCount: number;
  totalCount: number;
  status: string;
  activeSessionId?: string | null;
}

interface TeachingSession {
  id: string;
  startOrder: number;
  currentOrder: number;
  startedAt: string;
  status: 'active' | 'ended' | 'interrupted';
}

interface TeachingDetail {
  assignment: {
    id: string;
    class_id: string;
    class_name?: string | null;
    resource_type: ResourceType;
    resource_id: string;
    resource_title?: string | null;
    student_count?: number;
  };
  items: TeachingItem[];
  state: TeachingState | null;
  sessions: TeachingSession[];
}

function elapsedLabel(startedAt?: string): string {
  if (!startedAt) return '00:00';
  const ms = Date.now() - new Date(startedAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return '00:00';
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function TeachingWorkspace(props: {
  assignmentId: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { assignmentId, onClose, onChanged } = props;
  const [detail, setDetail] = useState<TeachingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [startOrder, setStartOrder] = useState(1);
  const [startNote, setStartNote] = useState('');
  const [endNote, setEndNote] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [, forceTick] = useState(0);
  const timerRef = useRef<number | null>(null);

  const activeSession = useMemo<TeachingSession | null>(() => {
    if (!detail) return null;
    return (
      detail.sessions.find((s) => s.status === 'active') ||
      (detail.state?.activeSessionId
        ? detail.sessions.find((s) => s.id === detail.state?.activeSessionId) || null
        : null)
    );
  }, [detail]);

  const currentOrder = detail?.state?.currentOrder || startOrder;
  const total = detail?.items.length || 0;
  const resourceType = detail?.assignment.resource_type || 'course';
  const unit = resourceType === 'course' ? '课时' : '步骤';

  const load = useCallback(async () => {
    try {
      const data = await ccApi.get<TeachingDetail>(`/teacher/assignments/${assignmentId}/teaching`);
      setDetail(data);
      setStartOrder(data.state?.currentOrder || 1);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '授课数据加载失败');
    } finally {
      setLoading(false);
    }
  }, [assignmentId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (activeSession?.status !== 'active') return;
    timerRef.current = window.setInterval(() => forceTick((n) => n + 1), 1000);
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, [activeSession?.id, activeSession?.status]);

  const applyResult = (result: { state: TeachingState; session?: TeachingSession }) => {
    setDetail((prev) => {
      if (!prev) return prev;
      const sessions = result.session
        ? [result.session, ...prev.sessions.filter((s) => s.id !== result.session!.id)]
        : prev.sessions;
      return { ...prev, state: result.state, sessions };
    });
  };

  const startClass = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await ccApi.post('/teacher/teaching-sessions/start', {
        assignmentId,
        startOrder,
        note: startNote,
      });
      applyResult(result);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : '开始上课失败');
    } finally {
      setBusy(false);
    }
  };

  const updateOrder = async (order: number, extra: Record<string, unknown> = {}) => {
    if (!activeSession || busy) return;
    const safeOrder = Math.min(Math.max(order, 1), total);
    setBusy(true);
    setError(null);
    try {
      const result = await ccApi.post(
        `/teacher/teaching-sessions/${activeSession.id}/progress`,
        { currentOrder: safeOrder, ...extra },
      );
      applyResult(result);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : '课时进度更新失败');
    } finally {
      setBusy(false);
    }
  };

  const completeAndNext = async () => {
    if (!activeSession || busy) return;
    const isLast = currentOrder >= total;
    await updateOrder(currentOrder, { completeCurrent: true, goNext: !isLast });
  };

  const endClass = async () => {
    if (!activeSession || busy) return;
    setBusy(true);
    setError(null);
    try {
      await ccApi.post(`/teacher/teaching-sessions/${activeSession.id}/end`, { note: endNote });
      onChanged();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : '结束课堂失败');
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2100,
        background: '#f5f7fb',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <header
        style={{
          height: 64,
          flexShrink: 0,
          background: '#fff',
          borderBottom: '1px solid #e8edf4',
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          padding: '0 22px',
        }}
      >
        <button type="button" className="aiup-btn aiup-btn-secondary" onClick={onClose}>
          <ArrowLeft size={15} />
          返回
        </button>
        <div style={{ minWidth: 0, flex: '1 1 auto', width: '100%' }}>
          <div
            style={{
              fontSize: 16,
              fontWeight: 900,
              color: '#172033',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {detail?.assignment.resource_title || '授课中'}
          </div>
          <div
            style={{
              fontSize: 12,
              color: '#8a94a6',
              marginTop: 2,
              display: 'flex',
              alignItems: 'center',
              minWidth: 0,
              whiteSpace: 'nowrap',
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {detail?.assignment.class_name || '班级'}
            </span>
            <Users size={12} style={{ marginLeft: 10, marginRight: 4, flexShrink: 0 }} />
            <span style={{ flexShrink: 0 }}>{detail?.assignment.student_count || 0} 人</span>
          </div>
        </div>
        {activeSession && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              background: '#eefbf3',
              color: '#15803d',
              borderRadius: 999,
              padding: '7px 13px',
              fontWeight: 800,
              fontSize: 13,
              flexShrink: 0,
              marginLeft: 'auto',
            }}
          >
            <Clock3 size={14} />
            {elapsedLabel(activeSession.startedAt)}
          </div>
        )}
      </header>

      <div style={{ flex: 1, overflowY: 'auto', padding: '22px 26px 110px' }}>
        <div style={{ maxWidth: 1240, margin: '0 auto' }}>
          {loading ? (
            <div className="aiup-card" style={{ padding: 50, textAlign: 'center', color: '#8a94a6' }}>
              正在准备授课内容…
            </div>
          ) : error && !detail ? (
            <div className="aiup-card" style={{ padding: 30, color: '#b42318' }}>
              {error}
            </div>
          ) : !activeSession ? (
            <div className="aiup-card" style={{ maxWidth: 620, margin: '40px auto', padding: 30 }}>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 900 }}>开始本节课</h2>
              <p style={{ color: '#667085', fontSize: 13.5, lineHeight: 1.7, marginTop: 8 }}>
                系统会记录本次上课时间，并在结束后保存这个班当前上到的{unit}。
              </p>

              <label style={{ display: 'block', marginTop: 22, fontSize: 13, fontWeight: 700 }}>
                起始{unit}
                <select
                  className="aiup-input"
                  style={{ width: '100%', marginTop: 8 }}
                  value={startOrder}
                  disabled={busy || total === 0}
                  onChange={(e) => setStartOrder(Number(e.target.value))}
                >
                  {detail?.items.map((item) => (
                    <option key={item.id} value={item.order}>
                      第 {item.order} {unit} · {item.title}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'block', marginTop: 16, fontSize: 13, fontWeight: 700 }}>
                本节课备注（可选）
                <textarea
                  className="aiup-input"
                  style={{ width: '100%', minHeight: 88, marginTop: 8, resize: 'vertical' }}
                  placeholder="例如：重点讲解第二部分，课堂练习未完成。"
                  value={startNote}
                  onChange={(e) => setStartNote(e.target.value)}
                />
              </label>

              {error && <div style={{ color: '#b42318', fontSize: 13, marginTop: 14 }}>{error}</div>}

              <button
                type="button"
                className="aiup-btn aiup-btn-primary"
                style={{ marginTop: 22, width: '100%', justifyContent: 'center', padding: '11px 16px' }}
                disabled={busy || total === 0}
                onClick={() => void startClass()}
              >
                {busy ? '正在创建课堂…' : '确认开始上课'}
              </button>
            </div>
          ) : (
            <>
              {error && (
                <div
                  style={{
                    background: '#fff1f0',
                    border: '1px solid #ffccc7',
                    color: '#b42318',
                    borderRadius: 12,
                    padding: '10px 14px',
                    marginBottom: 14,
                    fontSize: 13,
                  }}
                >
                  {error}
                </div>
              )}
              {resourceType === 'course' ? (
                <CoursePlayer
                  courseId={detail!.assignment.resource_id}
                  teacherPreview
                  hideHeader
                  order={currentOrder}
                  completedOrders={detail!.state?.completedOrders || []}
                  onOrderChange={(order) => void updateOrder(order)}
                />
              ) : (
                <CaseRunner
                  caseId={detail!.assignment.resource_id}
                  teacherPreview
                  hideHeader
                  hideLocalNav
                  order={currentOrder}
                  completedOrders={detail!.state?.completedOrders || []}
                  onOrderChange={(order) => void updateOrder(order)}
                />
              )}
            </>
          )}
        </div>
      </div>

      {activeSession && (
        <footer
          style={{
            position: 'fixed',
            left: 0,
            right: 0,
            bottom: 0,
            height: 76,
            background: 'rgba(255,255,255,.96)',
            borderTop: '1px solid #e5eaf2',
            boxShadow: '0 -8px 30px rgba(20, 39, 72, .08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            padding: '0 24px',
            zIndex: 10,
          }}
        >
          <button
            type="button"
            className="aiup-btn aiup-btn-secondary"
            disabled={busy || currentOrder <= 1}
            onClick={() => void updateOrder(currentOrder - 1)}
          >
            <ChevronLeft size={15} />
            上一{unit}
          </button>

          <div style={{ minWidth: 150, textAlign: 'center' }}>
            <div style={{ fontWeight: 900, color: '#172033' }}>
              第 {currentOrder} / {total} {unit}
            </div>
            <div style={{ fontSize: 12, color: '#8a94a6', marginTop: 2 }}>
              已完成 {detail?.state?.completedCount || 0} 个
            </div>
          </div>

          <button
            type="button"
            className="aiup-btn aiup-btn-primary"
            disabled={busy || currentOrder >= total && detail?.state?.completedOrders?.includes(currentOrder)}
            onClick={() => void completeAndNext()}
          >
            <CheckCircle2 size={15} />
            {currentOrder >= total ? '完成最后' + unit : `完成并进入下一${unit}`}
            {currentOrder < total && <ChevronRight size={15} />}
          </button>

          <button
            type="button"
            className="aiup-btn"
            style={{ background: '#fff1f0', color: '#b42318', border: '1px solid #ffd5d2' }}
            disabled={busy}
            onClick={() => {
              setEndNote('');
              setConfirmEnd(true);
            }}
          >
            <Flag size={14} />
            结束本节课
          </button>
        </footer>
      )}

      {confirmEnd && activeSession && (
        <div
          onClick={() => (busy ? undefined : setConfirmEnd(false))}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,.38)',
            zIndex: 30,
            display: 'grid',
            placeItems: 'center',
            padding: 20,
          }}
        >
          <div
            className="aiup-card"
            onClick={(e) => e.stopPropagation()}
            style={{ width: 'min(480px, 100%)', padding: 24 }}
          >
            <h3 style={{ margin: 0, fontSize: 19, fontWeight: 900 }}>结束本节课？</h3>
            <p style={{ color: '#667085', fontSize: 13, lineHeight: 1.7 }}>
              当前进度会保存为第 {currentOrder} {unit}。结束后学生端不会被自动关闭，本次授课记录可在“上课记录”中查看。
            </p>
            <textarea
              className="aiup-input"
              style={{ width: '100%', minHeight: 92, resize: 'vertical' }}
              placeholder="本节课备注（可选）"
              value={endNote}
              onChange={(e) => setEndNote(e.target.value)}
            />
            {error && <div style={{ color: '#b42318', fontSize: 13, marginTop: 10 }}>{error}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="aiup-btn aiup-btn-secondary" onClick={() => setConfirmEnd(false)}>
                继续上课
              </button>
              <button
                type="button"
                className="aiup-btn aiup-btn-primary"
                disabled={busy}
                onClick={() => void endClass()}
              >
                {busy ? '保存中…' : '确认结束并保存'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
