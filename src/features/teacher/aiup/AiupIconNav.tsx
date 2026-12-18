import React, { useEffect, useState } from 'react';
import {
  GraduationCap,
  BookMarked,
  Users,
  ClipboardPen,
  Wrench,
  ClipboardList,
  ClipboardCheck,
  BarChart3,
  Cloud,
  ShieldCheck,
  LogOut,
  User,
  PanelLeft,
} from 'lucide-react';
import { useAppData } from '../../../context/AppDataContext';
import {
  resetMenuPermissions,
  useEnsureMenuPermissions,
  useMenuPermissions,
  type MenuKey,
} from './menuPermissions';

type IconType = React.ComponentType<{ size?: number; className?: string }>;

interface AiupMenuEntry {
  key: MenuKey | 'permissions';
  label: string;
  icon: IconType;
  tab: string;
  /** 仅管理员账号可见（如「权限管理」） */
  adminOnly?: boolean;
}

/**
 * 左侧菜单（顺序与项由用户指定，不再分组）：
 * 课程教学 / 课程资源 / 我的班级 / 开课备课 / 实训工具 / 测评中心 / 作业批改 / 学情分析 / 我的积分
 * 管理员额外可见：权限管理（按教师账号授权可用模块）
 */
const MENU: AiupMenuEntry[] = [
  { key: 'teach', label: '课程教学', icon: GraduationCap, tab: 'dashboard' },
  { key: 'resource', label: '课程资源', icon: BookMarked, tab: 'resources' },
  { key: 'my_class', label: '我的班级', icon: Users, tab: 'classes' },
  { key: 'prepare', label: '开课备课', icon: ClipboardPen, tab: 'prepare' },
  { key: 'lab', label: '实训工具', icon: Wrench, tab: 'lab' },
  { key: 'assessment', label: '测评中心', icon: ClipboardList, tab: 'assessments' },
  { key: 'homework', label: '作业批改', icon: ClipboardCheck, tab: 'homework_review' },
  { key: 'analytics', label: '学情分析', icon: BarChart3, tab: 'student_analytics' },
  { key: 'points', label: '我的积分', icon: Cloud, tab: 'points' },
  { key: 'permissions', label: '权限管理', icon: ShieldCheck, tab: 'permissions_admin', adminOnly: true },
];

const NAV_STORAGE_KEY = 'aiup-nav-collapsed';

export function AiupIconNav() {
  const appData = useAppData();
  const { teacherTab, setTeacherTab, session, mainNavCollapsed, setMainNavCollapsed } = appData;
  const [userOpen, setUserOpen] = useState(false);
  const perms = useMenuPermissions();
  // 登录后 / 切换账号后拉取当前账号的菜单授权
  useEnsureMenuPermissions(session?.userId || session?.username || null);

  // 按授权过滤左侧菜单：管理员看全部；教师只看被勾选的模块
  const visibleMenu = MENU.filter((entry) => {
    if (entry.adminOnly) return perms.isAdmin;
    if (perms.isAdmin) return true;
    return perms.allowed.includes(entry.key as MenuKey);
  });

  const expanded = !mainNavCollapsed;

  // 侧栏展开/收缩状态跨刷新保持
  useEffect(() => {
    try {
      if (window.localStorage.getItem(NAV_STORAGE_KEY) === '1') setMainNavCollapsed(true);
    } catch {
      /* localStorage 不可用时按默认展开 */
    }
  }, [setMainNavCollapsed]);

  const toggleNav = () => {
    const next = !mainNavCollapsed;
    setMainNavCollapsed(next);
    try {
      window.localStorage.setItem(NAV_STORAGE_KEY, next ? '1' : '0');
    } catch {
      /* 忽略写入失败 */
    }
  };

  const avatarChar = (session?.name || session?.username || '师').trim().charAt(0);
  const userName = session?.name || '教师';

  // 高亮：原功能 tab 归属到最接近的菜单项；未匹配的不高亮
  const activeKey = (() => {
    const inMenu = MENU.find((m) => m.tab === teacherTab);
    if (inMenu) return inMenu.key;
    if (teacherTab === 'classes_detail') return 'my_class';
    if (teacherTab === 'courses' || teacherTab === 'lesson_editor' || teacherTab === 'xuean_editor') return 'prepare';
    return '';
  })();

  const handleLogout = appData.handleLogout ?? appData.onLogout;

  return (
    <nav className={`aiup-icon-nav${expanded ? ' is-expanded' : ''}`} aria-label="教师主导航">
      <div className="aiup-nav-head">
        <button
          type="button"
          className="aiup-nav-brand"
          aria-label="回到首页"
          title="回到首页"
          onClick={() => setTeacherTab('dashboard')}
        >
          <span className="aiup-logo-mark" />
          {expanded ? <span className="aiup-nav-brand-text">Aiiama 1.0</span> : null}
        </button>
        <button
          type="button"
          className="aiup-nav-toggle"
          aria-label={expanded ? '收起菜单' : '展开菜单'}
          title={expanded ? '收起菜单' : '展开菜单'}
          onClick={toggleNav}
        >
          <PanelLeft size={16} />
        </button>
      </div>

      <div className="aiup-nav-scroll">
        <div className="aiup-nav-group">
          {visibleMenu.map((entry) => {
            const Icon = entry.icon;
            const isActive = activeKey === entry.key;
            return (
              <button
                key={entry.key}
                type="button"
                onClick={() => setTeacherTab(entry.tab)}
                aria-label={entry.label}
                aria-current={isActive ? 'page' : undefined}
                title={expanded ? undefined : entry.label}
                className={`aiup-nav-item${isActive ? ' is-active' : ''}`}
              >
                <Icon size={expanded ? 19 : 21} />
                <span className="aiup-nav-label">{entry.label}</span>
                <span className="aiup-tip">{entry.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 用户头像 + 弹层 */}
      <div className="aiup-nav-foot">
        <div
          className="aiup-nav-avatar"
          role="button"
          tabIndex={0}
          title={userName}
          onClick={() => setUserOpen((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setUserOpen((v) => !v);
          }}
        >
          {avatarChar}
        </div>
        {expanded ? <span className="aiup-nav-user-name">{userName}</span> : null}

        {userOpen && (
          <div className="aiup-user-pop">
            <div className="aiup-more-title" style={{ color: '#1d2129', paddingTop: 8 }}>
              {userName}
            </div>
            <button
              type="button"
              className="aiup-more-item"
              onClick={() => {
                appData.setProfileOpen?.(true);
                setUserOpen(false);
              }}
            >
              <User size={16} />
              个人资料
            </button>
            <button
              type="button"
              className="aiup-more-item"
              onClick={() => {
                resetMenuPermissions();
                setUserOpen(false);
                handleLogout?.();
              }}
            >
              <LogOut size={16} />
              退出登录
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
