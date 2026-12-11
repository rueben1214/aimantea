import React, { useState } from 'react';
import {
  GraduationCap,
  Users,
  Cloud,
  BookMarked,
  Wrench,
  ClipboardPen,
  Send,
  Star,
  BarChart3,
  Globe,
  UserCheck,
  MoreHorizontal,
  CalendarDays,
  MonitorCog,
  Puzzle,
  CircleHelp,
  Shield,
  BookOpen,
  ClipboardList,
  LogOut,
  User,
} from 'lucide-react';
import { useAppData } from '../../../context/AppDataContext';

type IconType = React.ComponentType<{ size?: number; className?: string }>;

interface AiupMenuEntry {
  key: string;
  label: string;
  icon: IconType;
  tab: string;
}

/** 与 AI-UP 左侧菜单严格一致的 11 项。 */
const MENU: AiupMenuEntry[] = [
  { key: 'teach', label: '课程教学', icon: GraduationCap, tab: 'dashboard' },
  { key: 'my_class', label: '我的班级', icon: Users, tab: 'classes' },
  { key: 'points', label: '我的积分', icon: Cloud, tab: 'points' },
  { key: 'resource', label: '课程资源', icon: BookMarked, tab: 'resources' },
  { key: 'lab', label: '实训工具', icon: Wrench, tab: 'lab' },
  { key: 'prepare', label: '开课备课', icon: ClipboardPen, tab: 'prepare' },
  { key: 'assign', label: '作业下发', icon: Send, tab: 'assign' },
  { key: 'review', label: '作业批改', icon: Star, tab: 'review' },
  { key: 'analytics', label: '学情分析', icon: BarChart3, tab: 'analytics' },
  { key: 'job', label: '岗位分析', icon: Globe, tab: 'job' },
  { key: 'interview', label: '面试推荐', icon: UserCheck, tab: 'interview' },
];

/** 「更多 / 系统」里收纳 openlearn 原有功能，避免改造后丢失入口。 */
const MORE_ITEMS: Array<{ label: string; icon: IconType; tab: string; adminOnly?: boolean }> = [
  { label: '课程管理', icon: BookOpen, tab: 'courses' },
  { label: '测评中心', icon: ClipboardList, tab: 'assessments' },
  { label: '课表管理', icon: CalendarDays, tab: 'timetable' },
  { label: '机房管理', icon: MonitorCog, tab: 'computer_labs' },
  { label: '插件中心', icon: Puzzle, tab: 'plugins' },
  { label: '帮助文档', icon: CircleHelp, tab: 'help' },
  { label: '管理后台', icon: Shield, tab: 'admin_directory', adminOnly: true },
];

export function AiupIconNav() {
  const appData = useAppData();
  const { teacherTab, setTeacherTab, session, approvals } = appData;
  const [moreOpen, setMoreOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);

  const isAdmin = session?.subRole === 'administrator';
  const avatarChar = (session?.name || session?.username || '师').trim().charAt(0);
  const reviewCount = approvals?.length ?? 0;

  // 高亮：课程教学=首页；原功能 tab 也归属到对应 AI-UP 菜单
  const activeKey = (() => {
    const inMenu = MENU.find((m) => m.tab === teacherTab);
    if (inMenu) return inMenu.key;
    if (teacherTab === 'classes_detail') return 'my_class';
    if (['courses'].includes(teacherTab)) return 'prepare';
    if (['assessments'].includes(teacherTab)) return 'assign';
    if (teacherTab.startsWith('admin_')) return '';
    return '';
  })();

  const handleMorePick = (tab: string) => {
    setTeacherTab(tab);
    setMoreOpen(false);
  };

  const handleLogout = appData.handleLogout ?? appData.onLogout;

  return (
    <nav className="aiup-icon-nav" aria-label="教师主导航" style={{ position: 'relative' }}>
      <div className="aiup-nav-list">
        {MENU.map((entry) => {
          const Icon = entry.icon;
          const isActive = activeKey === entry.key;
          return (
            <button
              key={entry.key}
              type="button"
              onClick={() => setTeacherTab(entry.tab)}
              aria-label={entry.label}
              aria-current={isActive ? 'page' : undefined}
              className={`aiup-nav-item${isActive ? ' is-active' : ''}`}
            >
              <Icon size={21} />
              {entry.key === 'review' && reviewCount > 0 && (
                <span className="aiup-nav-dot">{reviewCount}</span>
              )}
              <span className="aiup-nav-label">{entry.label}</span>
            </button>
          );
        })}
      </div>

      {/* 更多 / 系统入口 */}
      <div className="aiup-nav-more" style={{ position: 'relative', marginTop: 6 }}>
        <button
          type="button"
          className="aiup-nav-item"
          aria-label="更多系统功能"
          onClick={() => setMoreOpen((v) => !v)}
        >
          <MoreHorizontal size={21} />
          <span className="aiup-nav-label">更多系统</span>
        </button>

        {moreOpen && (
          <div className="aiup-more-pop">
            <div className="aiup-more-title">系统功能</div>
            {MORE_ITEMS.filter((it) => !it.adminOnly || isAdmin).map((it) => {
              const Icon = it.icon;
              return (
                <button
                  key={it.tab}
                  type="button"
                  className="aiup-more-item"
                  onClick={() => handleMorePick(it.tab)}
                >
                  <Icon size={16} />
                  {it.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 用户头像 + 弹层 */}
      <div className="aiup-nav-avatar-wrap" style={{ position: 'relative' }}>
        <div
          className="aiup-nav-avatar"
          role="button"
          tabIndex={0}
          title={session?.name || '教师'}
          onClick={() => setUserOpen((v) => !v)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setUserOpen((v) => !v);
          }}
        >
          {avatarChar}
        </div>

        {userOpen && (
          <div className="aiup-user-pop">
            <div className="aiup-more-title" style={{ color: '#1d2129', paddingTop: 8 }}>
              {session?.name || '教师'}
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
