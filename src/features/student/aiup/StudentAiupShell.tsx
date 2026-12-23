import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookMarked,
  ClipboardList,
  Cloud,
  LogOut,
  PanelLeft,
  User,
  Users,
  Wrench,
} from 'lucide-react';
import { useAppData } from '../../../context/AppDataContext';
import '../../teacher/aiup/aiup-grow.css';
import StudentMyClasses from '../StudentMyClasses';
import StudentLearnCenter from '../../course-center/student/StudentLearnCenter';
import { StudentAssessmentsView } from '../../assessment/student/StudentAssessmentsView';
import { StudentAnalyticsPage } from './StudentAnalyticsPage';
import { StudentLabPlaceholderPage, StudentPointsPlaceholderPage } from './StudentPlaceholderPages';

type StudentTab = 'classes' | 'resources' | 'assessments' | 'lab' | 'points' | 'analytics';

type ClassContext = { id: string; name: string } | null;

const MENU: Array<{ key: StudentTab; label: string; icon: React.ComponentType<{ size?: number }> }> = [
  { key: 'classes', label: '我的班级', icon: Users },
  { key: 'resources', label: '课程资源', icon: BookMarked },
  { key: 'assessments', label: '测评中心', icon: ClipboardList },
  { key: 'lab', label: '实训平台', icon: Wrench },
  { key: 'points', label: '我的积分', icon: Cloud },
  { key: 'analytics', label: '学情分析', icon: BarChart3 },
];

const TAB_SET = new Set<StudentTab>(MENU.map((item) => item.key));
const NAV_STORAGE_KEY = 'student-aiup-nav-collapsed';

function readTabFromHash(): StudentTab {
  if (typeof window === 'undefined') return 'classes';
  const match = window.location.hash.match(/^#\/student\/([a-z-]+)/);
  const tab = match?.[1] as StudentTab | undefined;
  return tab && TAB_SET.has(tab) ? tab : 'classes';
}

function writeTabHash(tab: StudentTab, replace = false) {
  const next = `#/student/${tab}`;
  if (window.location.hash === next) return;
  if (replace) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${next}`);
  else window.location.hash = next;
}

export function StudentAiupShell() {
  const { session, handleLogout, setProfileOpen } = useAppData();
  const [tab, setTab] = useState<StudentTab>(() => readTabFromHash());
  const [collapsed, setCollapsed] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [classContext, setClassContext] = useState<ClassContext>(null);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(NAV_STORAGE_KEY) === '1') setCollapsed(true);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => setTab(readTabFromHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    writeTabHash(tab, true);
  }, [tab]);

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      const next = !value;
      try {
        window.localStorage.setItem(NAV_STORAGE_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const selectTab = useCallback((next: StudentTab) => {
    if (next === 'resources') setClassContext(null);
    setTab(next);
    writeTabHash(next);
  }, []);

  const openClassResources = useCallback((classId: string, className: string) => {
    setClassContext({ id: classId, name: className });
    setTab('resources');
    writeTabHash('resources');
  }, []);

  const backToClasses = useCallback(() => {
    setClassContext(null);
    setTab('classes');
    writeTabHash('classes');
  }, []);

  const userName = session?.name || session?.username || '学生';
  const avatarChar = userName.trim().charAt(0) || '学';

  const content = useMemo(() => {
    if (tab === 'classes') {
      return (
        <div className="h-full min-h-0 overflow-auto">
          <StudentMyClasses embedded onStudyClass={openClassResources} />
        </div>
      );
    }

    if (tab === 'resources') {
      return (
        <div className="h-full min-h-0 overflow-auto">
          <StudentLearnCenter
            embedded
            initialClassId={classContext?.id ?? null}
            initialClassName={classContext?.name ?? ''}
            onBackToClasses={classContext ? backToClasses : undefined}
          />
        </div>
      );
    }

    if (tab === 'assessments') {
      return (
        <div className="h-full min-h-0 overflow-auto">
          <StudentAssessmentsView lang="zh" embedded />
        </div>
      );
    }

    if (tab === 'lab') {
      return (
        <div className="h-full min-h-0 overflow-auto">
          <StudentLabPlaceholderPage />
        </div>
      );
    }

    if (tab === 'points') {
      return (
        <div className="h-full min-h-0 overflow-auto">
          <StudentPointsPlaceholderPage />
        </div>
      );
    }

    return (
      <div className="h-full min-h-0 overflow-auto">
        <StudentAnalyticsPage />
      </div>
    );
  }, [tab, classContext, openClassResources, backToClasses]);

  return (
    <div
      data-student-aiup-shell=""
      className="relative flex h-full min-h-0 flex-1 flex-row overflow-hidden bg-app text-main"
    >
      <nav className={`aiup-icon-nav${collapsed ? '' : ' is-expanded'}`} aria-label="学生主导航">
        <div className="aiup-nav-head">
          <button
            type="button"
            className="aiup-nav-brand"
            aria-label="回到我的班级"
            title="回到我的班级"
            onClick={() => selectTab('classes')}
          >
            <span className="aiup-logo-mark" />
            {!collapsed && <span className="aiup-nav-brand-text">Aiiama 1.0</span>}
          </button>
          <button
            type="button"
            className="aiup-nav-toggle"
            aria-label={collapsed ? '展开菜单' : '收起菜单'}
            title={collapsed ? '展开菜单' : '收起菜单'}
            onClick={toggleCollapsed}
          >
            <PanelLeft size={16} />
          </button>
        </div>

        <div className="aiup-nav-scroll">
          <div className="aiup-nav-group">
            {MENU.map((entry) => {
              const Icon = entry.icon;
              const active = tab === entry.key;
              return (
                <button
                  key={entry.key}
                  type="button"
                  className={`aiup-nav-item${active ? ' is-active' : ''}`}
                  aria-label={entry.label}
                  aria-current={active ? 'page' : undefined}
                  title={collapsed ? entry.label : undefined}
                  onClick={() => selectTab(entry.key)}
                >
                  <Icon size={collapsed ? 21 : 19} />
                  <span className="aiup-nav-label">{entry.label}</span>
                  <span className="aiup-tip">{entry.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="aiup-nav-foot">
          <div
            className="aiup-nav-avatar"
            role="button"
            tabIndex={0}
            title={userName}
            onClick={() => setUserOpen((value) => !value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') setUserOpen((value) => !value);
            }}
          >
            {avatarChar}
          </div>
          {!collapsed && <span className="aiup-nav-user-name">{userName}</span>}

          {userOpen && (
            <div className="aiup-user-pop">
              <div className="aiup-more-title" style={{ color: '#1d2129', paddingTop: 8 }}>
                {userName}
              </div>
              <button
                type="button"
                className="aiup-more-item"
                onClick={() => {
                  setProfileOpen?.(true);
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

      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <main className="min-h-0 flex-1 overflow-hidden">{content}</main>
      </div>
    </div>
  );
}

export default StudentAiupShell;
