/**
 * 账号权限管理（方案 A · AI-UP 风格）
 *
 * - 仅管理员账号可见（侧边栏入口 adminOnly）；
 * - 按教师账号勾选可用的左侧功能模块：未勾选的模块该账号登录后不显示、也进不去；
 * - 默认全开（库里无记录 = 全部模块），管理员按需取消；
 * - 管理员账号固定拥有全部模块，不可修改。
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  RefreshCw,
  Loader2,
  Save,
  Lock,
  RotateCcw,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useOptionalAppData } from '../../../../context/AppDataContext';
import {
  ALL_MENU_KEYS,
  MENU_DESC,
  MENU_LABELS,
  type MenuKey,
} from '../menuPermissions';

interface AccountRow {
  userId: string;
  username: string;
  name: string;
  role: string;
  status: string;
  isAdmin: boolean;
  restricted: boolean;
  allowed: MenuKey[];
}

function sameKeys(a: MenuKey[], b: MenuKey[]): boolean {
  if (a.length !== b.length) return false;
  const sb = new Set(b);
  return a.every((k) => sb.has(k));
}

export function PermissionAdminPage() {
  const appData = useOptionalAppData();
  const zh = appData?.lang !== 'en';
  const addToast = appData?.addToast;

  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, MenuKey[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/teacher-menu-permissions/accounts', { credentials: 'same-origin' });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      const list: AccountRow[] = data.accounts || [];
      setAccounts(list);
      const next: Record<string, MenuKey[]> = {};
      for (const a of list) next[a.userId] = a.allowed;
      setDrafts(next);
    } catch (e: any) {
      setError(e?.message || (zh ? '加载账号列表失败' : 'Failed to load accounts'));
    } finally {
      setLoading(false);
    }
  }, [zh]);

  useEffect(() => {
    void load();
  }, [load]);

  const dirtyCount = useMemo(
    () => accounts.filter((a) => !a.isAdmin && !sameKeys(drafts[a.userId] ?? [], a.allowed)).length,
    [accounts, drafts],
  );

  const toggleKey = (userId: string, key: MenuKey) => {
    setDrafts((prev) => {
      const cur = prev[userId] ?? [];
      const next = cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key];
      return { ...prev, [userId]: ALL_MENU_KEYS.filter((k) => next.includes(k)) };
    });
  };

  const setAll = (userId: string, checked: boolean) => {
    setDrafts((prev) => ({ ...prev, [userId]: checked ? [...ALL_MENU_KEYS] : [] }));
  };

  const saveOne = async (account: AccountRow) => {
    const allowed = drafts[account.userId] ?? [];
    setSavingId(account.userId);
    try {
      const res = await fetch(`/api/teacher-menu-permissions/${encodeURIComponent(account.userId)}`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allowed }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }
      const savedKeys: MenuKey[] = data.allowed ?? allowed;
      setAccounts((prev) =>
        prev.map((a) =>
          a.userId === account.userId
            ? { ...a, allowed: savedKeys, restricted: savedKeys.length < ALL_MENU_KEYS.length }
            : a,
        ),
      );
      setDrafts((prev) => ({ ...prev, [account.userId]: savedKeys }));
      if (addToast) {
        addToast(
          zh ? '权限已保存' : 'Permissions saved',
          savedKeys.length === ALL_MENU_KEYS.length
            ? zh
              ? `「${account.name}」已恢复为全部模块可用`
              : `${account.name} now has all modules`
            : zh
              ? `「${account.name}」可用 ${savedKeys.length}/${ALL_MENU_KEYS.length} 个模块，已立即生效（刷新或重新登录后界面更新）`
              : `${account.name} now has ${savedKeys.length}/${ALL_MENU_KEYS.length} modules`,
          'success',
        );
      }
    } catch (e: any) {
      if (addToast) {
        addToast(zh ? '保存失败' : 'Save failed', e?.message || '请求失败', 'error');
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="h-full overflow-auto bg-surface-secondary">
      <div className="max-w-5xl mx-auto px-6 py-6 flex flex-col gap-4">
        {/* 页头 */}
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <ShieldCheck size={20} />
            </div>
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-main">{zh ? '账号权限管理' : 'Account Permissions'}</h1>
              <p className="text-xs text-muted mt-0.5">
                {zh
                  ? '按教师账号配置可用的左侧功能模块：未勾选的模块该账号登录后看不到、也进不去对应页面与接口。'
                  : 'Choose which sidebar modules each teacher can use. Unchecked modules are hidden and blocked.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-theme bg-surface text-xs font-semibold text-main hover:bg-surface-secondary disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            {zh ? '刷新' : 'Refresh'}
          </button>
        </div>

        {/* 说明条 */}
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3 text-xs text-indigo-700 leading-relaxed">
          {zh
            ? '默认全部模块可用，取消勾选即可禁用；管理员账号固定拥有全部模块。保存后对该账号立即生效——该教师刷新页面或重新登录后左侧菜单即按授权显示。'
            : 'All modules are enabled by default; uncheck to disable. Administrator accounts always keep all modules.'}
        </div>

        {/* 状态 */}
        {loading ? (
          <div className="rounded-xl border border-theme bg-surface p-10 flex items-center justify-center gap-2 text-sm text-muted">
            <Loader2 size={18} className="animate-spin" />
            {zh ? '正在加载账号…' : 'Loading accounts…'}
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-5 flex items-center gap-2 text-sm text-red-600">
            <AlertCircle size={16} />
            {error}
          </div>
        ) : accounts.length === 0 ? (
          <div className="rounded-xl border border-theme bg-surface p-10 text-center text-sm text-muted">
            {zh ? '还没有教师账号。可先在管理后台创建教师账号，再回来授权。' : 'No teacher accounts yet.'}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {accounts.map((account) => {
              const draft = drafts[account.userId] ?? [];
              const isDirty = !account.isAdmin && !sameKeys(draft, account.allowed);
              const saving = savingId === account.userId;
              return (
                <div key={account.userId} className="rounded-xl border border-theme bg-surface p-4">
                  {/* 账号信息 */}
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-bold text-main truncate">{account.name}</span>
                      <span className="text-xs text-muted">@{account.username}</span>
                      {account.isAdmin ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-600 text-2xs font-semibold">
                          <Lock size={10} /> {zh ? '管理员' : 'Admin'}
                        </span>
                      ) : account.restricted ? (
                        <span className="px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-600 text-2xs font-semibold">
                          {zh ? `已限制 ${account.allowed.length}/${ALL_MENU_KEYS.length}` : `Restricted ${account.allowed.length}/${ALL_MENU_KEYS.length}`}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-600 text-2xs font-semibold">
                          {zh ? '默认全部' : 'Full access'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {account.isAdmin ? (
                        <span className="inline-flex items-center gap-1 text-2xs text-muted">
                          <Lock size={11} /> {zh ? '固定全部模块，不可修改' : 'Locked to all modules'}
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setAll(account.userId, true)}
                            className="px-2 py-1 rounded-md border border-theme text-2xs font-semibold text-main hover:bg-surface-secondary cursor-pointer"
                          >
                            {zh ? '全选' : 'All'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setAll(account.userId, false)}
                            className="px-2 py-1 rounded-md border border-theme text-2xs font-semibold text-main hover:bg-surface-secondary cursor-pointer"
                          >
                            {zh ? '清空' : 'None'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDrafts((prev) => ({ ...prev, [account.userId]: [...ALL_MENU_KEYS] }))}
                            title={zh ? '恢复默认全部模块' : 'Restore all'}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-theme text-2xs font-semibold text-muted hover:text-main hover:bg-surface-secondary cursor-pointer"
                          >
                            <RotateCcw size={11} /> {zh ? '恢复默认' : 'Reset'}
                          </button>
                          <button
                            type="button"
                            disabled={!isDirty || saving}
                            onClick={() => void saveOne(account)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-2xs font-semibold hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                            {saving ? (zh ? '保存中…' : 'Saving…') : zh ? '保存' : 'Save'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* 模块勾选 */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-3">
                    {ALL_MENU_KEYS.map((key) => {
                      const checked = account.isAdmin || draft.includes(key);
                      return (
                        <label
                          key={key}
                          className={`flex items-start gap-2 rounded-lg border px-3 py-2 transition-colors ${
                            checked
                              ? 'border-indigo-200 bg-indigo-50/50'
                              : 'border-theme bg-surface opacity-70'
                          } ${account.isAdmin ? 'cursor-default' : 'cursor-pointer hover:border-indigo-300'}`}
                        >
                          <input
                            type="checkbox"
                            className="mt-0.5 accent-indigo-600"
                            checked={checked}
                            disabled={account.isAdmin}
                            onChange={() => toggleKey(account.userId, key)}
                          />
                          <span className="min-w-0">
                            <span className="block text-xs font-bold text-main">{MENU_LABELS[key]}</span>
                            <span className="block text-2xs text-muted leading-snug mt-0.5">
                              {MENU_DESC[key]}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  {isDirty && (
                    <div className="mt-2.5 text-2xs text-amber-600 inline-flex items-center gap-1">
                      <AlertCircle size={11} />
                      {zh ? '有未保存的修改，点击右上角「保存」生效' : 'Unsaved changes'}
                    </div>
                  )}
                  {!isDirty && !account.isAdmin && account.restricted && (
                    <div className="mt-2.5 text-2xs text-emerald-600 inline-flex items-center gap-1">
                      <CheckCircle2 size={11} />
                      {zh ? `当前生效：${account.allowed.length}/${ALL_MENU_KEYS.length} 个模块` : `${account.allowed.length}/${ALL_MENU_KEYS.length} modules active`}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {dirtyCount > 0 && (
          <div className="text-2xs text-amber-600">
            {zh ? `共 ${dirtyCount} 个账号有未保存的修改。` : `${dirtyCount} account(s) have unsaved changes.`}
          </div>
        )}
      </div>
    </div>
  );
}

export default PermissionAdminPage;
