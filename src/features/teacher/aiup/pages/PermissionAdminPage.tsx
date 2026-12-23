/**
 * 账号权限管理（方案 A 2.0 · 教师分组）
 *
 * - 仅管理员账号可见（侧边栏入口 adminOnly）；
 * - 标题旁「＋ 添加」：添加教师账号 / 新建教师分组 / 添加界面权限；
 * - 页面仅管理教师账号与教师分组；每个分组可设默认权限模板，组内成员默认继承；
 * - 每个分组标题右侧也有「＋ 添加」：新建教师并直接加入本组，或选择已有教师加入；
 * - 个人可展开单独勾选保存（覆盖分组模板），也可「恢复继承」；
 * - 未分组账号与全局默认保持「默认全部开放」；管理员账号固定全部模块、不在列表中展示。
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Loader2,
  Save,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  X,
  Plus,
  Trash2,
  UserPlus,
  FolderPlus,
  Users,
  Settings,
} from 'lucide-react';
import { useOptionalAppData } from '../../../../context/AppDataContext';

type SubjectType = 'teacher' | 'student';

interface MenuDef {
  key: string;
  label: string;
  desc: string;
}

interface TemplateDef {
  key: string;
  name: string;
  keys: string[];
}

interface AccountItem {
  subjectType: SubjectType;
  id: string;
  name: string;
  username: string;
  status?: string | null;
  groupId: string | null;
  groupName: string | null;
  hasOverride: boolean;
  overrideKeys: string[] | null;
  overrideTemplateKey: string | null;
  allowed: string[];
  source: 'personal' | 'group' | 'default';
  templateKey: string | null;
  templateName: string;
}

interface GroupItem {
  id: string;
  name: string;
  subjectType: SubjectType;
  templateKey: string | null;
  templateName: string;
  defaultAllowed: string[];
  total: number;
  members: AccountItem[];
}

interface AdminItem {
  id: string;
  name: string;
  username: string;
}

interface OverviewData {
  success: true;
  templates: Record<SubjectType, TemplateDef[]>;
  menuDefs: Record<SubjectType, MenuDef[]>;
  allKeys: Record<SubjectType, string[]>;
  admins: AdminItem[];
  groups: GroupItem[];
  ungrouped: Record<SubjectType, AccountItem[]>;
}

type ModalState =
  | { type: 'addAccount'; groupId?: string; lockGroup?: boolean }
  | { type: 'group'; mode: 'create' | 'edit'; group?: GroupItem }
  | { type: 'addExisting'; group: GroupItem }
  | { type: 'pickAccount' }
  | null;

type OpenMenu = string | null;

/** 未分组卡片在折叠状态里的 key */
const UNGROUPED_KEY = '__ungrouped__';

function accKey(a: { subjectType: SubjectType; id: string }): string {
  return `${a.subjectType}:${a.id}`;
}

function sameKeys(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sb = new Set(b);
  return a.every((k) => sb.has(k));
}

/** 按已勾选的模块集合匹配内置模板名称，没有完全一致的返回「自定义」 */
function templateNameOf(templates: TemplateDef[], keys: string[]): string {
  const match = templates.find((t) => sameKeys(t.keys, keys));
  return match?.name || '自定义';
}

async function apiJson(url: string, init?: RequestInit): Promise<any> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...init,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || data.success === false) {
    throw new Error((data && data.error) || `HTTP ${res.status}`);
  }
  return data;
}

const BTN =
  'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-theme text-2xs font-semibold text-main hover:bg-surface-secondary cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const BTN_PRIMARY =
  'inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-indigo-600 text-white text-2xs font-semibold hover:bg-indigo-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed';
const INPUT =
  'w-full rounded-lg border border-theme bg-surface px-2.5 py-2 text-sm text-main outline-none focus:border-indigo-400';
const LABEL = 'block text-xs font-semibold text-muted mb-1';

export function PermissionAdminPage() {
  const appData = useOptionalAppData();
  const zh = appData?.lang !== 'en';
  const addToast = appData?.addToast;

  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});
  /** 已展开「调整」的成员卡片（可多选），默认全部收起 */
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [modal, setModal] = useState<ModalState>(null);
  /** 已展开的分组（groupId 或 UNGROUPED_KEY），默认全部收起 */
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());

  const toggleGroupOpen = useCallback((key: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const openGroupKey = useCallback((key: string) => {
    setOpenGroups((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const notify = useCallback(
    (title: string, desc: string, type: 'success' | 'error' | 'info' = 'info') => {
      if (addToast) addToast(title, desc, type);
    },
    [addToast],
  );

  const applyData = useCallback((next: OverviewData) => {
    setData(next);
    const nextDrafts: Record<string, string[]> = {};
    const collect = (a: AccountItem) => {
      nextDrafts[accKey(a)] = [...a.allowed];
    };
    next.groups.forEach((g) => g.members.forEach(collect));
    (['teacher', 'student'] as SubjectType[]).forEach((t) => next.ungrouped[t].forEach(collect));
    setDrafts(nextDrafts);
  }, []);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const d = await apiJson('/api/teacher-menu-permissions/overview');
        applyData(d as OverviewData);
      } catch (e: any) {
        setError(e?.message || (zh ? '加载权限管理数据失败' : 'Failed to load permissions'));
      } finally {
        setLoading(false);
      }
    },
    [applyData, zh],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const closeMenu = () => setOpenMenu(null);

  const toggleExpand = (a: AccountItem) => {
    const key = accKey(a);
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  /** 批量展开/收起一组成员的「调整」面板 */
  const setMembersExpanded = useCallback((accounts: AccountItem[], open: boolean) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      accounts.forEach((a) => {
        const k = accKey(a);
        if (open) next.add(k);
        else next.delete(k);
      });
      return next;
    });
  }, []);

  const toggleDraftKey = (a: AccountItem, key: string) => {
    const ak = accKey(a);
    const keys = (data?.allKeys[a.subjectType] || []).slice();
    setDrafts((prev) => {
      const cur = prev[ak] ?? a.allowed;
      const next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key];
      return { ...prev, [ak]: keys.filter((k) => next.includes(k)) };
    });
  };

  const setDraftAll = (a: AccountItem, all: boolean) => {
    const keys = all ? (data?.allKeys[a.subjectType] || []).slice() : [];
    setDrafts((prev) => ({ ...prev, [accKey(a)]: keys }));
  };

  const saveMember = async (a: AccountItem) => {
    const ak = accKey(a);
    const draft = drafts[ak] ?? a.allowed;
    setSavingKey(ak);
    try {
      const res = await apiJson(
        `/api/teacher-menu-permissions/accounts/${a.subjectType}/${encodeURIComponent(a.id)}`,
        { method: 'PUT', body: JSON.stringify({ allowed: draft }) },
      );
      notify(
        zh ? '权限已保存' : 'Permissions saved',
        zh
          ? `「${a.name}」可用 ${res.allowed.length}/${(data?.allKeys[a.subjectType] || []).length} 个模块，已立即生效`
          : `${a.name} now has ${res.allowed.length} modules`,
        'success',
      );
      await load(true);
    } catch (e: any) {
      notify(zh ? '保存失败' : 'Save failed', e?.message || '请求失败', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const resetMember = async (a: AccountItem) => {
    const ak = accKey(a);
    setSavingKey(ak);
    try {
      const res = await apiJson(
        `/api/teacher-menu-permissions/accounts/${a.subjectType}/${encodeURIComponent(a.id)}`,
        { method: 'PUT', body: JSON.stringify({ reset: true }) },
      );
      notify(
        zh ? '已恢复继承' : 'Reset to inherited',
        zh
          ? `「${a.name}」当前生效：${res.templateName || '默认'}（${res.allowed.length} 个模块）`
          : `${a.name} restored`,
        'success',
      );
      await load(true);
    } catch (e: any) {
      notify(zh ? '恢复失败' : 'Reset failed', e?.message || '请求失败', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const removeMember = async (group: GroupItem, a: AccountItem) => {
    const ak = accKey(a);
    setSavingKey(ak);
    try {
      await apiJson(
        `/api/teacher-menu-permissions/groups/${encodeURIComponent(group.id)}/members/${a.subjectType}/${encodeURIComponent(a.id)}`,
        { method: 'DELETE' },
      );
      notify(zh ? '已移出分组' : 'Removed', zh ? `「${a.name}」已回到未分组` : `${a.name} moved to ungrouped`, 'success');
      setExpanded((prev) => {
        if (!prev.has(ak)) return prev;
        const next = new Set(prev);
        next.delete(ak);
        return next;
      });
      await load(true);
    } catch (e: any) {
      notify(zh ? '移出失败' : 'Remove failed', e?.message || '请求失败', 'error');
    } finally {
      setSavingKey(null);
    }
  };

  const teacherCount = useMemo(() => {
    if (!data) return 0;
    const grouped = data.groups.filter((g) => g.subjectType === 'teacher').reduce((n, g) => n + g.members.length, 0);
    return grouped + data.ungrouped.teacher.length;
  }, [data]);

  const teacherGroupKeys = useMemo(
    () => [...(data?.groups.filter((g) => g.subjectType === 'teacher').map((g) => g.id) || []), UNGROUPED_KEY],
    [data],
  );
  const allCollapsed = teacherGroupKeys.every((k) => !openGroups.has(k));
  const toggleAllGroups = () => {
    setOpenGroups(allCollapsed ? new Set(teacherGroupKeys) : new Set());
  };

  const menuItems = [
    { key: 'add-teacher', label: zh ? '添加教师账号' : 'Add teacher', icon: <UserPlus size={13} />, run: () => setModal({ type: 'addAccount' }) },
    { key: 'new-teacher-group', label: zh ? '新建教师分组' : 'New teacher group', icon: <FolderPlus size={13} />, run: () => setModal({ type: 'group', mode: 'create' }) },
    { key: 'pick-permission', label: zh ? '添加界面权限' : 'Grant permission', icon: <Settings size={13} />, run: () => setModal({ type: 'pickAccount' }) },
  ];

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        {/* 标题 + 右侧添加下拉 */}
        <div className="aiup-page-title-row" style={{ position: 'relative', zIndex: 30 }}>
          <h1 className="aiup-page-title">{zh ? '权限管理' : 'Permissions'}</h1>
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((prev) => (prev === 'header' ? null : 'header'))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
              aria-haspopup="menu"
              aria-expanded={openMenu === 'header'}
            >
              <Plus size={14} /> {zh ? '添加' : 'Add'} <ChevronDown size={12} />
            </button>
            {openMenu === 'header' && (
              <div
                role="menu"
                className="absolute right-0 mt-1 w-52 rounded-xl border border-theme bg-surface shadow-lg py-1.5 z-50"
              >
                {menuItems.map((item, idx) => (
                  <React.Fragment key={item.key}>
                    {idx === 2 && <div className="my-1 border-t border-theme" />}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeMenu();
                        item.run();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs text-main hover:bg-surface-secondary cursor-pointer text-left"
                    >
                      <span className="text-indigo-600">{item.icon}</span>
                      {item.label}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        </div>

        {openMenu === 'header' && <div className="fixed inset-0 z-[20]" onClick={closeMenu} aria-hidden="true" />}

        {loading && !data ? (
          <div className="aiup-card aiup-card-pad flex items-center justify-center gap-2 text-sm text-muted">
            <Loader2 size={18} className="animate-spin" />
            {zh ? '正在加载账号与分组…' : 'Loading accounts and groups…'}
          </div>
        ) : error ? (
          <div className="aiup-card aiup-card-pad flex items-center gap-2 text-sm text-red-600">
            <AlertCircle size={16} />
            {error}
            <button type="button" className={BTN + ' ml-2'} onClick={() => void load()}>
              {zh ? '重试' : 'Retry'}
            </button>
          </div>
        ) : data ? (
          <>
            {/* 身份标题（仅教师账号）+ 全部收起/展开 */}
            <div className="flex items-center justify-between gap-2 border-b border-theme">
              <span className="relative pb-2.5 text-sm font-bold text-main after:absolute after:left-0 after:right-0 after:bottom-0 after:h-0.5 after:bg-indigo-600">
                {zh ? '教师账号' : 'Teachers'} {teacherCount}
              </span>
              {teacherGroupKeys.length > 0 && (
                <button type="button" className={BTN + ' mb-1.5'} onClick={toggleAllGroups}>
                  {allCollapsed ? (zh ? '全部展开' : 'Expand all') : zh ? '全部收起' : 'Collapse all'}
                </button>
              )}
            </div>

            {/* 分组卡片 */}
            {data.groups
              .filter((g) => g.subjectType === 'teacher')
              .map((group) => (
                <GroupCard
                  key={group.id}
                  group={group}
                  zh={zh}
                  data={data}
                  drafts={drafts}
                  expanded={expanded}
                  savingKey={savingKey}
                  openMenu={openMenu}
                  setOpenMenu={setOpenMenu}
                  collapsed={!openGroups.has(group.id)}
                  onToggleCollapse={() => toggleGroupOpen(group.id)}
                  onToggleMembers={(open) => setMembersExpanded(group.members, open)}
                  onToggleExpand={toggleExpand}
                  onToggleKey={toggleDraftKey}
                  onSetAll={setDraftAll}
                  onSave={saveMember}
                  onReset={resetMember}
                  onRemoveMember={removeMember}
                  onAddNew={(g) =>
                    setModal({
                      type: 'addAccount',
                      groupId: g.id,
                      lockGroup: true,
                    })
                  }
                  onAddExisting={(g) => setModal({ type: 'addExisting', group: g })}
                  onEditGroup={(g) => setModal({ type: 'group', mode: 'edit', group: g })}
                />
              ))}

            {/* 未分组 */}
            <UngroupedSection
              accounts={data.ungrouped.teacher}
              data={data}
              zh={zh}
              drafts={drafts}
              expanded={expanded}
              savingKey={savingKey}
              collapsed={!openGroups.has(UNGROUPED_KEY)}
              onToggleCollapse={() => toggleGroupOpen(UNGROUPED_KEY)}
              onToggleMembers={(open) => setMembersExpanded(data.ungrouped.teacher, open)}
              onToggleExpand={toggleExpand}
              onToggleKey={toggleDraftKey}
              onSetAll={setDraftAll}
              onSave={saveMember}
              onReset={resetMember}
              onAdd={() => setModal({ type: 'addAccount' })}
            />

          </>
        ) : null}
      </div>

      {/* 弹窗 */}
      {modal?.type === 'addAccount' && data && (
        <AddAccountModal
          zh={zh}
          data={data}
          presetGroupId={modal.groupId}
          lockGroup={modal.lockGroup === true}
          onClose={() => setModal(null)}
          onDone={async () => {
            if (modal.groupId) openGroupKey(modal.groupId);
            setModal(null);
            await load(true);
          }}
          notify={notify}
        />
      )}
      {modal?.type === 'group' && data && (
        <GroupModal
          zh={zh}
          data={data}
          mode={modal.mode}
          group={modal.group}
          onClose={() => setModal(null)}
          onDone={async () => {
            setModal(null);
            await load(true);
          }}
          notify={notify}
        />
      )}
      {modal?.type === 'addExisting' && data && (
        <AddExistingModal
          zh={zh}
          data={data}
          group={modal.group}
          onClose={() => setModal(null)}
          onDone={async () => {
            openGroupKey(modal.group.id);
            setModal(null);
            await load(true);
          }}
          notify={notify}
        />
      )}
      {modal?.type === 'pickAccount' && data && (
        <PickAccountModal
          zh={zh}
          data={data}
          onClose={() => setModal(null)}
          onPick={(a) => {
            setModal(null);
            openGroupKey(a.groupId || UNGROUPED_KEY);
            setExpanded(new Set([accKey(a)]));
            setTimeout(() => {
              const el = document.getElementById(`perm-card-${a.subjectType}-${a.id}`);
              if (el && typeof el.scrollIntoView === 'function') {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }
            }, 100);
          }}
        />
      )}
    </div>
  );
}

/* ───────────────────────── 分组卡片 ───────────────────────── */

function GroupCard(props: {
  group: GroupItem;
  data: OverviewData;
  zh: boolean;
  drafts: Record<string, string[]>;
  expanded: Set<string>;
  savingKey: string | null;
  openMenu: OpenMenu;
  setOpenMenu: (v: OpenMenu) => void;
  onToggleExpand: (a: AccountItem) => void;
  onToggleKey: (a: AccountItem, key: string) => void;
  onSetAll: (a: AccountItem, all: boolean) => void;
  onSave: (a: AccountItem) => void;
  onReset: (a: AccountItem) => void;
  onRemoveMember: (g: GroupItem, a: AccountItem) => void;
  onAddNew: (g: GroupItem) => void;
  onAddExisting: (g: GroupItem) => void;
  onEditGroup: (g: GroupItem) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onToggleMembers: (open: boolean) => void;
}) {
  const {
    group,
    data,
    zh,
    drafts,
    expanded,
    savingKey,
    openMenu,
    setOpenMenu,
    onToggleExpand,
    onToggleKey,
    onSetAll,
    onSave,
    onReset,
    onRemoveMember,
    onAddNew,
    onAddExisting,
    onEditGroup,
    collapsed,
    onToggleMembers,
  } = props;
  const menuKey = `group:${group.id}`;
  const roleLabel = zh ? '教师' : 'teacher';
  const total = data.allKeys.teacher.length;
  const anyMemberExpanded = group.members.some((a) => expanded.has(accKey(a)));
  const templateLabel =
    group.templateName === '自定义'
      ? `${group.templateName}（${group.defaultAllowed.length}/${total}）`
      : group.templateName;

  return (
    <div className="aiup-card p-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={props.onToggleCollapse}
          aria-expanded={!collapsed}
          className="flex items-center gap-2 flex-wrap min-w-0 text-left cursor-pointer group"
        >
          <span
            className={`inline-flex items-center justify-center w-5 h-5 rounded-md border shrink-0 transition-colors ${
              collapsed
                ? 'border-theme text-muted bg-surface group-hover:border-indigo-300'
                : 'border-indigo-200 text-indigo-600 bg-indigo-50'
            }`}
          >
            <ChevronRight size={13} className={`transition-transform ${collapsed ? '' : 'rotate-90'}`} />
          </span>
          <span className="px-1.5 py-0.5 rounded-md text-2xs font-semibold bg-indigo-50 text-indigo-600">
            {zh ? '教师分组' : 'Teacher group'}
          </span>
          <span className="text-sm font-bold text-main">{group.name}</span>
          <span className="text-xs text-muted">
            {group.members.length} {zh ? '人' : 'members'} · {zh ? '默认模板：' : 'Template: '}
            {templateLabel}
          </span>
        </button>
        {!collapsed && (
        <div className="flex items-center gap-1.5 relative">
          <button
            type="button"
            className={BTN_PRIMARY}
            onClick={() => setOpenMenu(openMenu === menuKey ? null : menuKey)}
            aria-haspopup="menu"
            aria-expanded={openMenu === menuKey}
          >
            <Plus size={13} /> {zh ? '添加' : 'Add'} <ChevronDown size={11} />
          </button>
          {openMenu === menuKey && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-1 w-56 rounded-xl border border-theme bg-surface shadow-lg py-1.5 z-50"
            >
              <button
                type="button"
                role="menuitem"
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-main hover:bg-surface-secondary cursor-pointer text-left"
                onClick={() => {
                  setOpenMenu(null);
                  onAddNew(group);
                }}
              >
                <UserPlus size={13} className="text-indigo-600" />
                {zh ? `新建${roleLabel}并加入本组` : `New ${roleLabel} in this group`}
              </button>
              <button
                type="button"
                role="menuitem"
                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-main hover:bg-surface-secondary cursor-pointer text-left"
                onClick={() => {
                  setOpenMenu(null);
                  onAddExisting(group);
                }}
              >
                <Users size={13} className="text-indigo-600" />
                {zh ? `选择已有${roleLabel}加入本组…` : `Add existing ${roleLabel}…`}
              </button>
            </div>
          )}
          {group.members.length > 0 && (
            <button
              type="button"
              className={BTN}
              onClick={() => onToggleMembers(!anyMemberExpanded)}
            >
              {anyMemberExpanded ? (zh ? '全部收起' : 'Collapse all') : zh ? '全部展开' : 'Expand all'}
            </button>
          )}
          <button type="button" className={BTN} onClick={() => onEditGroup(group)}>
            <Settings size={12} /> {zh ? '分组设置' : 'Settings'}
          </button>
        </div>
        )}
      </div>

      {!collapsed && (group.members.length === 0 ? (
        <div className="rounded-lg border border-dashed border-theme px-4 py-5 text-center text-xs text-muted mt-3">
          {zh ? '分组里还没有成员，点右上角「＋ 添加」把老师加进来。' : 'No members yet. Use “Add” to invite teachers.'}
        </div>
      ) : (
        <div className="flex flex-col gap-2 mt-3">
          {group.members.map((a) => (
            <MemberCard
              key={accKey(a)}
              account={a}
              group={group}
              data={data}
              zh={zh}
              draft={drafts[accKey(a)] ?? a.allowed}
              expanded={expanded.has(accKey(a))}
              saving={savingKey === accKey(a)}
              onToggleExpand={() => onToggleExpand(a)}
              onToggleKey={(k) => onToggleKey(a, k)}
              onSetAll={(all) => onSetAll(a, all)}
              onSave={() => onSave(a)}
              onReset={() => onReset(a)}
              onRemove={() => onRemoveMember(group, a)}
            />
          ))}
        </div>
      ))}
      {openMenu === menuKey && <div className="fixed inset-0 z-40" onClick={() => setOpenMenu(null)} aria-hidden="true" />}
    </div>
  );
}

/* ───────────────────────── 未分组 ───────────────────────── */

function UngroupedSection(props: {
  accounts: AccountItem[];
  data: OverviewData;
  zh: boolean;
  drafts: Record<string, string[]>;
  expanded: Set<string>;
  savingKey: string | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onToggleMembers: (open: boolean) => void;
  onToggleExpand: (a: AccountItem) => void;
  onToggleKey: (a: AccountItem, key: string) => void;
  onSetAll: (a: AccountItem, all: boolean) => void;
  onSave: (a: AccountItem) => void;
  onReset: (a: AccountItem) => void;
  onAdd: () => void;
}) {
  const { accounts, data, zh, drafts, expanded, savingKey, collapsed } = props;
  const anyMemberExpanded = accounts.some((a) => expanded.has(accKey(a)));
  return (
    <div className="aiup-card p-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={props.onToggleCollapse}
          aria-expanded={!collapsed}
          className="flex items-center gap-2 flex-wrap min-w-0 text-left cursor-pointer group"
        >
          <span
            className={`inline-flex items-center justify-center w-5 h-5 rounded-md border shrink-0 transition-colors ${
              collapsed
                ? 'border-theme text-muted bg-surface group-hover:border-indigo-300'
                : 'border-indigo-200 text-indigo-600 bg-indigo-50'
            }`}
          >
            <ChevronRight size={13} className={`transition-transform ${collapsed ? '' : 'rotate-90'}`} />
          </span>
          <span className="text-sm font-bold text-main">{zh ? '未分组' : 'Ungrouped'}</span>
          <span className="text-xs text-muted">
            {accounts.length} {zh ? '人' : 'accounts'} · {zh ? '未单独设置时默认全部开放' : 'Default all open'}
          </span>
        </button>
        {!collapsed && (
          <div className="flex items-center gap-1.5">
            <button type="button" className={BTN_PRIMARY} onClick={props.onAdd}>
              <Plus size={13} /> {zh ? '添加' : 'Add'}
            </button>
            {accounts.length > 0 && (
              <button
                type="button"
                className={BTN}
                onClick={() => props.onToggleMembers(!anyMemberExpanded)}
              >
                {anyMemberExpanded ? (zh ? '全部收起' : 'Collapse all') : zh ? '全部展开' : 'Expand all'}
              </button>
            )}
          </div>
        )}
      </div>

      {!collapsed && (accounts.length > 0 ? (
        <div className="flex flex-col gap-2 mt-3">
          {accounts.map((a) => (
            <MemberCard
              key={accKey(a)}
              account={a}
              data={data}
              zh={zh}
              draft={drafts[accKey(a)] ?? a.allowed}
              expanded={expanded.has(accKey(a))}
              saving={savingKey === accKey(a)}
              onToggleExpand={() => props.onToggleExpand(a)}
              onToggleKey={(k) => props.onToggleKey(a, k)}
              onSetAll={(all) => props.onSetAll(a, all)}
              onSave={() => props.onSave(a)}
              onReset={() => props.onReset(a)}
            />
          ))}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-theme px-4 py-5 text-center text-xs text-muted mt-3">
          {zh ? '暂无未分组教师，点右上角「＋ 添加」新建账号' : 'No ungrouped teachers. Use “Add” to create one.'}
        </div>
      ))}
    </div>
  );
}

/* ───────────────────────── 成员卡片 ───────────────────────── */

function MemberCard(props: {
  account: AccountItem;
  group?: GroupItem;
  data: OverviewData;
  zh: boolean;
  draft: string[];
  expanded: boolean;
  saving: boolean;
  onToggleExpand: () => void;
  onToggleKey: (key: string) => void;
  onSetAll: (all: boolean) => void;
  onSave: () => void;
  onReset: () => void;
  onRemove?: () => void;
}) {
  const { account: a, group, data, zh, draft, expanded, saving } = props;
  const defs = data.menuDefs[a.subjectType];
  const total = data.allKeys[a.subjectType].length;
  const dirty = !sameKeys(draft, a.allowed);

  let badgeText: string;
  let badgeTone: 'warn' | 'ok';
  if (a.hasOverride) {
    badgeText = `个人设置 ${a.allowed.length}/${total}`;
    badgeTone = a.allowed.length < total ? 'warn' : 'ok';
  } else if (a.source === 'group') {
    badgeText = zh ? `继承分组模板 · ${a.templateName}（${a.allowed.length}/${total}）` : `Group template · ${a.templateName}`;
    badgeTone = a.allowed.length < total ? 'warn' : 'ok';
  } else {
    badgeText = zh ? `默认全部 ${a.allowed.length}/${total}` : `Default all ${a.allowed.length}/${total}`;
    badgeTone = 'ok';
  }

  return (
    <div
      id={`perm-card-${a.subjectType}-${a.id}`}
      className={`rounded-lg border ${expanded ? 'border-indigo-200' : 'border-theme'} bg-surface px-3 py-2.5`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="text-sm font-bold text-main">{a.name}</span>
          <span className="text-xs text-muted">@{a.username}</span>
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-2xs font-semibold ${
              badgeTone === 'warn' ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'
            }`}
          >
            {badgeTone === 'ok' && <CheckCircle2 size={10} />}
            {badgeText}
          </span>
          {a.hasOverride && a.overrideTemplateKey && (
            <span className="px-1.5 py-0.5 rounded-md bg-surface-secondary text-muted text-2xs">
              {a.templateName}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {!expanded ? (
            <button type="button" className={BTN} onClick={props.onToggleExpand}>
              {zh ? '展开调整' : 'Expand'}
            </button>
          ) : (
            <>
              <button type="button" className={BTN} onClick={() => props.onSetAll(true)} disabled={saving}>
                {zh ? '全选' : 'All'}
              </button>
              <button type="button" className={BTN} onClick={() => props.onSetAll(false)} disabled={saving}>
                {zh ? '清空' : 'None'}
              </button>
              {a.hasOverride && (
                <button
                  type="button"
                  className={BTN}
                  onClick={props.onReset}
                  disabled={saving}
                  title={zh ? '删除个人设置，重新继承分组/默认权限' : 'Clear personal override'}
                >
                  <RotateCcw size={11} /> {group ? (zh ? '恢复继承' : 'Inherit') : zh ? '恢复默认' : 'Reset'}
                </button>
              )}
              {props.onRemove && (
                <button
                  type="button"
                  className={BTN + ' text-red-600 hover:bg-red-50'}
                  onClick={props.onRemove}
                  disabled={saving}
                >
                  <Trash2 size={11} /> {zh ? '移出分组' : 'Remove'}
                </button>
              )}
              <button type="button" className={BTN_PRIMARY} onClick={props.onSave} disabled={saving || !dirty}>
                {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                {saving ? (zh ? '保存中…' : 'Saving…') : zh ? '保存' : 'Save'}
              </button>
              <button type="button" className={BTN} onClick={props.onToggleExpand} disabled={saving}>
                {zh ? '收起' : 'Collapse'}
              </button>
            </>
          )}
        </div>
      </div>

      {expanded && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-3">
            {defs.map((m) => {
              const checked = draft.includes(m.key);
              return (
                <label
                  key={m.key}
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
                    checked ? 'border-indigo-200 bg-indigo-50/50' : 'border-theme bg-surface opacity-70 hover:border-indigo-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-indigo-600"
                    checked={checked}
                    onChange={() => props.onToggleKey(m.key)}
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-main">{m.label}</span>
                    <span className="block text-2xs text-muted leading-snug mt-0.5">{m.desc}</span>
                  </span>
                </label>
              );
            })}
          </div>
          <div className="mt-2 flex items-center gap-3 flex-wrap text-2xs">
            {dirty ? (
              <span className="text-amber-600 inline-flex items-center gap-1">
                <AlertCircle size={11} /> {zh ? '有未保存的修改，点击「保存」后生效' : 'Unsaved changes'}
              </span>
            ) : a.hasOverride ? (
              <span className="text-emerald-600 inline-flex items-center gap-1">
                <CheckCircle2 size={11} /> {zh ? `当前生效：个人设置 ${a.allowed.length}/${total} 个模块` : `${a.allowed.length}/${total} modules active`}
              </span>
            ) : a.source === 'group' ? (
              <span className="text-muted inline-flex items-center gap-1">
                {zh
                  ? `当前继承分组「${a.groupName || ''}」模板：${a.templateName}（${a.allowed.length}/${total}）`
                  : `Inherited from group: ${a.templateName}`}
              </span>
            ) : (
              <span className="text-muted inline-flex items-center gap-1">
                {zh ? '当前未设置限制：默认全部模块开放' : 'No restriction: all modules open'}
              </span>
            )}
            {group && (
              <span className="text-muted">
                {zh ? `所属分组：${group.name}` : `Group: ${group.name}`}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ───────────────────────── 弹窗外壳 ───────────────────────── */

function ModalShell(props: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  widthClass?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/45 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={props.title}
        className={`w-full ${props.widthClass || 'max-w-md'} max-h-[86vh] overflow-y-auto rounded-2xl border border-theme bg-surface shadow-xl`}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-theme sticky top-0 bg-surface z-10">
          <strong className="text-sm font-bold text-main">{props.title}</strong>
          <button type="button" onClick={props.onClose} className="p-1 rounded-md text-muted hover:bg-surface-secondary cursor-pointer" aria-label="关闭">
            <X size={16} />
          </button>
        </div>
        <div className="p-4">{props.children}</div>
      </div>
    </div>
  );
}

/* ───────────────────────── 添加账号弹窗 ───────────────────────── */

function AddAccountModal(props: {
  zh: boolean;
  data: OverviewData;
  presetGroupId?: string;
  lockGroup: boolean;
  onClose: () => void;
  onDone: () => void | Promise<void>;
  notify: (title: string, desc: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { zh, data, presetGroupId, lockGroup, onClose, notify } = props;
  const subjectType: SubjectType = 'teacher';
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [groupId, setGroupId] = useState<string>(presetGroupId || '');
  const [templateKey, setTemplateKey] = useState<string>('inherit');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const groups = data.groups.filter((g) => g.subjectType === 'teacher');
  const templates = data.templates.teacher;
  const lockedGroup = lockGroup && presetGroupId ? data.groups.find((g) => g.id === presetGroupId) : undefined;

  const submit = async () => {
    setError(null);
    const trimmedName = name.trim();
    const trimmedUser = username.trim();
    if (!trimmedName) return setError(zh ? '请输入姓名' : 'Name is required');
    if (!trimmedUser) return setError(zh ? '请输入登录账号' : 'Account is required');
    if (!password) return setError(zh ? '请设置初始密码' : 'Password is required');

    setBusy(true);
    try {
      await apiJson('/api/teacher-menu-permissions/accounts', {
        method: 'POST',
        body: JSON.stringify({
          subjectType,
          name: trimmedName,
          username: trimmedUser,
          password,
          groupId: groupId || undefined,
          templateKey: templateKey === 'inherit' ? undefined : templateKey,
        }),
      });
      notify(
        zh ? '账号已添加' : 'Account created',
        zh
          ? `${trimmedName}（${trimmedUser}）已创建，可立即登录${lockedGroup ? `，并加入「${lockedGroup.name}」` : ''}`
          : `${trimmedName} (@${trimmedUser}) created`,
        'success',
      );
      await props.onDone();
    } catch (e: any) {
      setError(e?.message || (zh ? '添加失败' : 'Failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell title={zh ? '添加教师账号' : 'Add teacher'} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {lockedGroup && (
          <div className="text-xs text-muted">
            {zh ? `将添加教师账号并加入分组「${lockedGroup.name}」` : `Add teacher into ${lockedGroup.name}`}
          </div>
        )}

        <div>
          <label className={LABEL} htmlFor="add-acc-name">{zh ? '姓名' : 'Name'}</label>
          <input
            id="add-acc-name"
            className={INPUT}
            maxLength={40}
            placeholder={zh ? '如：陈老师' : 'e.g. Ms. Chen'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>
        <div>
          <label className={LABEL} htmlFor="add-acc-user">{zh ? '登录账号' : 'Username'}</label>
          <input
            id="add-acc-user"
            className={INPUT}
            maxLength={32}
            placeholder="teacher3"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>
        <div>
          <label className={LABEL} htmlFor="add-acc-pwd">{zh ? '初始密码' : 'Initial password'}</label>
          <input
            id="add-acc-pwd"
            type="text"
            className={INPUT}
            maxLength={64}
            placeholder={zh ? '至少 6 位，请告知本人并提醒首次登录后修改' : 'At least 6 characters'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div>
          <label className={LABEL} htmlFor="add-acc-group">{zh ? '所属分组' : 'Group'}</label>
          <select
            id="add-acc-group"
            className={INPUT}
            value={groupId}
            disabled={lockGroup}
            onChange={(e) => setGroupId(e.target.value)}
          >
            <option value="">{zh ? '未分组（不限制，默认全部开放）' : 'Ungrouped (all open)'}</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}（{zh ? '默认模板：' : ''}{g.templateName}）
              </option>
            ))}
          </select>
          {!lockGroup && (
            <div className="text-2xs text-muted mt-1">
              {zh ? '分组不在这里？先关闭弹窗，用标题旁「＋ 添加 → 新建分组」建好后再添加账号。' : 'Need a new group? Create it from the header “Add” menu first.'}
            </div>
          )}
        </div>
        <div>
          <label className={LABEL} htmlFor="add-acc-tpl">{zh ? '初始权限模板' : 'Initial template'}</label>
          <select id="add-acc-tpl" className={INPUT} value={templateKey} onChange={(e) => setTemplateKey(e.target.value)}>
            <option value="inherit">
              {groupId
                ? zh
                  ? '继承分组模板（推荐）'
                  : 'Inherit group template (recommended)'
                : zh
                  ? '默认（未分组则全部开放）'
                  : 'Default (all open)'}
            </option>
            {templates.map((t) => (
              <option key={t.key} value={t.key}>
                {t.name}（{t.keys.length}/{data.allKeys[subjectType].length}）
              </option>
            ))}
          </select>
          <div className="text-2xs text-muted mt-1">
            {zh ? '选择具体模板会为该账号单独保存，之后可在卡片里展开微调或「恢复继承」。' : 'A specific template becomes a personal override.'}
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-1.5 text-xs text-red-600" role="alert">
            <AlertCircle size={13} className="mt-0.5 shrink-0" /> {error}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={BTN} onClick={onClose} disabled={busy}>
            {zh ? '取消' : 'Cancel'}
          </button>
          <button type="button" className={BTN_PRIMARY} onClick={() => void submit()} disabled={busy}>
            {busy && <Loader2 size={12} className="animate-spin" />}
            {busy ? (zh ? '添加中…' : 'Creating…') : zh ? '确认添加' : 'Create'}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

/* ───────────────────────── 新建/编辑分组弹窗 ───────────────────────── */

function GroupModal(props: {
  zh: boolean;
  data: OverviewData;
  mode: 'create' | 'edit';
  group?: GroupItem;
  onClose: () => void;
  onDone: () => void | Promise<void>;
  notify: (title: string, desc: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { zh, data, mode, group, onClose, notify } = props;
  const subjectType: SubjectType = 'teacher';
  const [name, setName] = useState(group?.name || '');
  const [allowedKeys, setAllowedKeys] = useState<string[]>(() =>
    group ? [...group.defaultAllowed] : [...data.allKeys.teacher],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const templates = data.templates.teacher;
  const modules = data.menuDefs.teacher;
  const total = data.allKeys.teacher.length;

  const toggleKey = (key: string) => {
    setAllowedKeys((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      return data.allKeys.teacher.filter((k) => next.includes(k));
    });
  };

  const submit = async () => {
    setError(null);
    const trimmed = name.trim();
    if (!trimmed) return setError(zh ? '请输入分组名称' : 'Group name is required');
    const ordered = data.allKeys.teacher.filter((k) => allowedKeys.includes(k));
    const tplName = templateNameOf(templates, ordered);
    setBusy(true);
    try {
      if (mode === 'create') {
        await apiJson('/api/teacher-menu-permissions/groups', {
          method: 'POST',
          body: JSON.stringify({ name: trimmed, subjectType, defaultAllowed: ordered }),
        });
        notify(
          zh ? '分组已创建' : 'Group created',
          zh ? `「${trimmed}」已创建（默认权限：${tplName} ${ordered.length}/${total}），可在组内用「＋ 添加」加人` : trimmed,
          'success',
        );
      } else if (group) {
        await apiJson(`/api/teacher-menu-permissions/groups/${encodeURIComponent(group.id)}`, {
          method: 'PUT',
          body: JSON.stringify({ name: trimmed, defaultAllowed: ordered }),
        });
        notify(
          zh ? '分组已保存' : 'Group saved',
          zh ? `「${trimmed}」默认权限：${tplName}（${ordered.length}/${total} 个模块）` : trimmed,
          'success',
        );
      }
      await props.onDone();
    } catch (e: any) {
      setError(e?.message || (zh ? '保存失败' : 'Failed'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!group) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/api/teacher-menu-permissions/groups/${encodeURIComponent(group.id)}`, { method: 'DELETE' });
      notify(zh ? '分组已删除' : 'Group deleted', zh ? `「${group.name}」的成员已回到未分组，账号不受影响` : group.name, 'success');
      await props.onDone();
    } catch (e: any) {
      setError(e?.message || (zh ? '删除失败' : 'Failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell title={mode === 'create' ? (zh ? '新建教师分组' : 'New teacher group') : zh ? '分组设置' : 'Group settings'} onClose={onClose} widthClass="max-w-lg">
      <div className="flex flex-col gap-3">
        {mode === 'edit' && (
          <div className="text-xs text-muted">
            {zh ? `教师分组 · ${group?.members.length || 0} 位成员` : `Teacher group · ${group?.members.length || 0} members`}
          </div>
        )}

        <div>
          <label className={LABEL} htmlFor="group-name">{zh ? '分组名称' : 'Group name'}</label>
          <input
            id="group-name"
            className={INPUT}
            maxLength={30}
            placeholder={zh ? '如：专业课教师组' : 'e.g. Core teachers'}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>

        <div>
          <div className={`${LABEL} mb-1.5`}>{zh ? '分组默认权限（勾选九个模块）' : 'Default modules'}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {modules.map((m) => {
              const checked = allowedKeys.includes(m.key);
              return (
                <label
                  key={m.key}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 transition-colors cursor-pointer ${
                    checked ? 'border-indigo-200 bg-indigo-50/50' : 'border-theme bg-surface opacity-70 hover:border-indigo-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-indigo-600"
                    checked={checked}
                    onChange={() => toggleKey(m.key)}
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-main">{m.label}</span>
                    <span className="block text-2xs text-muted leading-snug mt-0.5">{m.desc}</span>
                  </span>
                </label>
              );
            })}
          </div>
          <div className="text-2xs text-muted mt-1.5">
            {zh
              ? '逐项勾选任意组合（与内置模板一致的会自动识别，否则记为「自定义」）；组内未单独保存权限的成员都使用这组默认权限，成员个人保存过权限的以个人为准。'
              : 'Tick modules individually. Members without personal overrides inherit these modules.'}
          </div>
        </div>

        {mode === 'create' && (
          <div className="text-2xs text-muted">
            {zh ? '建好后分组会出现在教师账号列表里，用分组标题右侧的「＋ 添加」把已有教师或新教师加入本组。' : 'Use the “Add” button in the group to add members.'}
          </div>
        )}

        {error && (
          <div className="flex items-start gap-1.5 text-xs text-red-600" role="alert">
            <AlertCircle size={13} className="mt-0.5 shrink-0" /> {error}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          {mode === 'edit' && group ? (
            <button
              type="button"
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-2xs font-semibold cursor-pointer disabled:opacity-40 ${
                confirmDelete
                  ? 'border-red-300 bg-red-50 text-red-600'
                  : 'border-theme text-red-600 hover:bg-red-50'
              }`}
              onClick={() => void remove()}
              disabled={busy}
            >
              <Trash2 size={12} /> {confirmDelete ? (zh ? '确认删除分组？再点一次' : 'Confirm delete') : zh ? '删除分组' : 'Delete group'}
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button type="button" className={BTN} onClick={onClose} disabled={busy}>
              {zh ? '取消' : 'Cancel'}
            </button>
            <button type="button" className={BTN_PRIMARY} onClick={() => void submit()} disabled={busy}>
              {busy && <Loader2 size={12} className="animate-spin" />}
              {mode === 'create' ? (zh ? '创建分组' : 'Create group') : zh ? '保存分组' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

/* ───────────────────────── 选择已有账号加入分组弹窗 ───────────────────────── */

function AddExistingModal(props: {
  zh: boolean;
  data: OverviewData;
  group: GroupItem;
  onClose: () => void;
  onDone: () => void | Promise<void>;
  notify: (title: string, desc: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const { zh, data, group, onClose, notify } = props;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const candidates = useMemo(() => {
    const list: AccountItem[] = [];
    for (const g of data.groups) {
      if (g.subjectType !== 'teacher') continue;
      for (const m of g.members) {
        if (g.id !== group.id) list.push(m);
      }
    }
    for (const m of data.ungrouped.teacher) list.push(m);
    return list.sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));
  }, [data, group]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const submit = async () => {
    if (selected.size === 0) return setError(zh ? '请至少选择一个账号' : 'Select at least one account');
    setBusy(true);
    setError(null);
    try {
      const ids = [...selected];
      await Promise.all(
        ids.map((id) =>
          apiJson(`/api/teacher-menu-permissions/groups/${encodeURIComponent(group.id)}/members`, {
            method: 'POST',
            body: JSON.stringify({ subjectType: 'teacher', subjectId: id }),
          }),
        ),
      );
      notify(zh ? '已加入分组' : 'Added to group', zh ? `${ids.length} 个账号已加入「${group.name}」` : `${ids.length} added`, 'success');
      await props.onDone();
    } catch (e: any) {
      setError(e?.message || (zh ? '加入失败' : 'Failed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell title={zh ? `选择已有教师加入「${group.name}」` : 'Add existing teachers'} onClose={onClose} widthClass="max-w-lg">
      <div className="flex flex-col gap-3">
        {candidates.length === 0 ? (
          <div className="rounded-lg border border-dashed border-theme px-4 py-6 text-center text-xs text-muted">
            {zh ? '没有可加入的账号了，可用分组里的「＋ 添加 → 新建账号并加入本组」。' : 'No available accounts.'}
          </div>
        ) : (
          <div className="flex flex-col gap-1.5 max-h-72 overflow-y-auto pr-1">
            {candidates.map((a) => {
              const checked = selected.has(a.id);
              return (
                <label
                  key={a.id}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 cursor-pointer ${
                    checked ? 'border-indigo-300 bg-indigo-50/50' : 'border-theme bg-surface hover:border-indigo-200'
                  }`}
                >
                  <input type="checkbox" className="accent-indigo-600" checked={checked} onChange={() => toggle(a.id)} />
                  <span className="flex-1 min-w-0">
                    <span className="text-sm font-semibold text-main">{a.name}</span>
                    <span className="text-xs text-muted ml-1.5">@{a.username}</span>
                  </span>
                  <span className="text-2xs text-muted shrink-0">
                    {a.groupId ? (zh ? `当前分组：${a.groupName || ''}（加入后移到本组）` : `Currently in ${a.groupName || ''}`) : zh ? '未分组' : 'Ungrouped'}
                  </span>
                </label>
              );
            })}
          </div>
        )}

        {error && (
          <div className="flex items-start gap-1.5 text-xs text-red-600" role="alert">
            <AlertCircle size={13} className="mt-0.5 shrink-0" /> {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" className={BTN} onClick={onClose} disabled={busy}>
            {zh ? '取消' : 'Cancel'}
          </button>
          <button type="button" className={BTN_PRIMARY} onClick={() => void submit()} disabled={busy || candidates.length === 0}>
            {busy && <Loader2 size={12} className="animate-spin" />}
            {busy ? (zh ? '加入中…' : 'Adding…') : `${zh ? '加入本组' : 'Add'}${selected.size ? `（${selected.size}）` : ''}`}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

/* ───────────────────────── 选择账号（添加界面权限入口） ───────────────────────── */

function PickAccountModal(props: {
  zh: boolean;
  data: OverviewData;
  onClose: () => void;
  onPick: (a: AccountItem) => void;
}) {
  const { zh, data, onClose, onPick } = props;
  const [keyword, setKeyword] = useState('');
  const all = useMemo(() => {
    const list: AccountItem[] = [];
    data.groups.forEach((g) => {
      if (g.subjectType === 'teacher') list.push(...g.members);
    });
    list.push(...data.ungrouped.teacher);
    return list;
  }, [data]);
  const kw = keyword.trim().toLowerCase();
  const filtered = kw
    ? all.filter((a) => `${a.name} ${a.username}`.toLowerCase().includes(kw))
    : all;

  return (
    <ModalShell title={zh ? '选择要调整权限的教师账号' : 'Pick a teacher account'} onClose={onClose} widthClass="max-w-lg">
      <div className="flex flex-col gap-3">
        <input
          className={INPUT}
          placeholder={zh ? '搜索姓名或账号…' : 'Search name or account…'}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          autoFocus
        />
        <div className="flex flex-col gap-1.5 max-h-80 overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed border-theme px-4 py-6 text-center text-xs text-muted">
              {zh ? '没有匹配的账号' : 'No matching accounts'}
            </div>
          ) : (
            filtered.map((a) => (
              <button
                key={accKey(a)}
                type="button"
                onClick={() => onPick(a)}
                className="flex items-center gap-2.5 rounded-lg border border-theme bg-surface px-3 py-2 text-left hover:border-indigo-300 hover:bg-indigo-50/40 cursor-pointer"
              >
                <span className="px-1.5 py-0.5 rounded-md text-2xs font-semibold bg-indigo-50 text-indigo-600">
                  {zh ? '教师' : 'Teacher'}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="text-sm font-semibold text-main">{a.name}</span>
                  <span className="text-xs text-muted ml-1.5">@{a.username}</span>
                </span>
                <span className="text-2xs text-muted shrink-0">
                  {a.groupName ? a.groupName : zh ? '未分组' : 'Ungrouped'} · {a.allowed.length}/{data.allKeys[a.subjectType].length}
                </span>
              </button>
            ))
          )}
        </div>
        <div className="text-2xs text-muted">
          {zh ? '选择后会展开该账号的模块勾选卡片。' : 'The account card will open.'}
        </div>
      </div>
    </ModalShell>
  );
}

export default PermissionAdminPage;
