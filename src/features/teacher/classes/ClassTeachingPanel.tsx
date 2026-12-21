import React, { useCallback, useEffect, useState } from 'react';
import { ccApi, mediaUrl } from '../../course-center/api';
import { StatusBadge } from '../../course-center/teacher/shared';
import TeacherPreview from '../../course-center/teacher/TeacherPreview';
import AssignResourceDialog from '../../course-center/teacher/AssignResourceDialog';
import '../../course-center/course-center.css';

type TeachingAssignment = {
  id: string;
  resource_type: 'course' | 'case';
  resource_id: string;
  resource_title?: string | null;
  resource_status?: string | null;
  category?: string | null;
  cover_asset_id?: string | null;
  item_count?: number;
  manual_count?: number;
  created_at: string;
};

/** 单班详情中的「正在教学」：课程资源卡片式布局，支持学生视角预览和移出本班。 */
export function ClassTeachingPanel({
  classId,
  onAssignmentsMutated,
}: {
  classId: string;
  onAssignmentsMutated?: () => void | Promise<void>;
}) {
  const [items, setItems] = useState<TeachingAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [pushOpen, setPushOpen] = useState(false);
  const [preview, setPreview] = useState<{ kind: 'course' | 'case'; id: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams({ classId });
      const data = await ccApi.get(`/teacher/assignments?${query.toString()}`);
      setItems(Array.isArray(data.assignments) ? data.assignments : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : '正在教学内容加载失败');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => {
    void load();
  }, [load]);

  const removeFromClass = async (item: TeachingAssignment) => {
    const resourceName = item.resource_title || '该课程';
    if (!window.confirm(`确定将「${resourceName}」移出本班吗？\n\n这只会移除本班的推送关系，不会删除课程资源库中的原始内容。`)) {
      return;
    }

    setRemovingId(item.id);
    try {
      await ccApi.del(`/teacher/assignments/${item.id}`);
      await Promise.all([load(), onAssignmentsMutated?.()]);
    } catch (e) {
      window.alert(e instanceof Error ? e.message : '删除失败，请稍后重试。');
    } finally {
      setRemovingId(null);
    }
  };

  if (loading) {
    return <div className="py-10 text-center text-sm text-gray-400">加载中…</div>;
  }

  if (error) {
    return <div className="py-10 text-center text-sm text-red-500">{error}</div>;
  }

  if (items.length === 0) {
    return (
      <div className="cc-empty">
        <div className="cc-empty-title">暂无正在教学的内容</div>
        <div>选择已发布的课程或项目案例，直接推送到本班。</div>
        <button
          type="button"
          className="cc-btn cc-btn-primary cc-btn-sm"
          style={{ marginTop: 14 }}
          onClick={() => setPushOpen(true)}
        >
          开设课程 / 推送课程到本班
        </button>
      </div>
    );
  }

  return (
    <div className="py-3">
      <div className="cc-grid">
        {items.map((item) => {
          const withdrawn = Boolean(item.resource_status && item.resource_status !== 'published');
          const unavailable = !item.resource_id || withdrawn;
          const meta =
            item.resource_type === 'course'
              ? `${item.category || '本校自建'} · ${item.item_count || 0} 课时 · ${item.manual_count || 0} 份手册`
              : `${item.category || '项目案例'} · ${item.item_count || 0} 个步骤`;

          return (
            <article className="cc-card" key={item.id}>
              <div className="cc-cover">
                {item.cover_asset_id ? (
                  <img src={mediaUrl(item.cover_asset_id)} alt="" />
                ) : (
                  <span>{item.resource_type === 'course' ? '🎬' : '🧩'}</span>
                )}
                <StatusBadge status={item.resource_status || 'draft'} />
              </div>

              <div className="cc-card-body">
                <div className="cc-card-title" title={item.resource_title || '内容已删除'}>
                  {item.resource_title || '内容已删除'}
                </div>
                <div className="cc-card-meta">{meta}</div>

                <div className="cc-card-actions">
                  <button
                    type="button"
                    className="cc-btn cc-btn-sm"
                    disabled={unavailable}
                    title={withdrawn ? '内容撤回发布后不可预览' : '以学生视角查看'}
                    onClick={() => {
                      if (item.resource_id) {
                        setPreview({ kind: item.resource_type, id: item.resource_id });
                      }
                    }}
                  >
                    查看
                  </button>
                  <button
                    type="button"
                    className="cc-btn cc-btn-sm cc-btn-danger"
                    disabled={removingId === item.id}
                    onClick={() => void removeFromClass(item)}
                  >
                    {removingId === item.id ? '移出中…' : '移出本班'}
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {preview && <TeacherPreview kind={preview.kind} id={preview.id} onClose={() => setPreview(null)} />}

      <AssignResourceDialog
        open={pushOpen}
        fixedClassId={classId}
        onClose={() => setPushOpen(false)}
        onAssigned={async () => {
          await Promise.all([load(), onAssignmentsMutated?.()]);
        }}
      />
    </div>
  );
}
