import React, { lazy, Suspense, useState, useEffect } from 'react';
import type { ClassTabKey } from './classes/ClassTabs';
import type { Dispatch, SetStateAction, MutableRefObject } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import type {
  Lesson,
  ClassType,
  StudentType,
  ScheduleType,
  StudentProgressType,
  AttendanceType,
  AIProvider,
  SessionType,
  ProcessType,
} from '../../types/app';
import { AiupIconNav } from './aiup/AiupIconNav';
import { AiupTopBar } from './aiup/AiupTopBar';
import { AiupClassesPage } from './aiup/pages/AiupClassesPage';
import { AiupResourcesPage } from './aiup/pages/AiupResourcesPage';
import { AiupPreparePage } from './aiup/pages/AiupPreparePage';
import { AiupAssignPage } from './aiup/pages/AiupAssignPage';
import { AiupReviewPage } from './aiup/pages/AiupReviewPage';
import { AiupAnalyticsPage } from './aiup/pages/AiupAnalyticsPage';
import {
  AiupPointsPage,
  AiupLabPage,
  AiupJobPage,
  AiupInterviewPage,
} from './aiup/pages/AiupPlaceholderPages';
import './aiup/aiup-grow.css';
import { PluginTabPanel } from '../../components/PluginTabPanel';
import { ActiveClassFloatingPill } from '../classroom/ActiveClassFloatingPill';

const Dashboard = lazy(() => import('./Dashboard').then((m) => ({ default: m.Dashboard })));
const LessonEditorView = lazy(() => import('./LessonEditorView').then((m) => ({ default: m.LessonEditorView })));
const LiveClassroomView = lazy(() =>
  import('../../components/LiveClassroomView').then((m) => ({ default: m.LiveClassroomView })),
);
const PluginView = lazy(() => import('./PluginView').then((m) => ({ default: m.PluginView })));
const CourseManagement = lazy(() => import('./CourseManagement').then((m) => ({ default: m.CourseManagement })));
const ClassesView = lazy(() => import('./classes/ClassesView').then((m) => ({ default: m.ClassesView })));
const TimetableView = lazy(() => import('./TimetableView').then((m) => ({ default: m.TimetableView })));
const AdminDirectoryView = lazy(() => import('./AdminDirectoryView').then((m) => ({ default: m.AdminDirectoryView })));
const ComputerLabView = lazy(() => import('./ComputerLabView').then((m) => ({ default: m.ComputerLabView })));
const HelpView = lazy(() => import('./HelpView').then((m) => ({ default: m.HelpView })));
const AssessmentCenter = lazy(() =>
  import('../assessment/AssessmentCenter').then((m) => ({ default: m.AssessmentCenter })),
);
const HomeworkReviewCenter = lazy(() =>
  import('./aiup/pages/HomeworkReviewCenter').then((m) => ({ default: m.HomeworkReviewCenter })),
);
const StudentAnalyticsCenter = lazy(() =>
  import('./aiup/pages/StudentAnalyticsCenter').then((m) => ({ default: m.StudentAnalyticsCenter })),
);
const PermissionAdminPage = lazy(() =>
  import('./aiup/pages/PermissionAdminPage').then((m) => ({ default: m.PermissionAdminPage })),
);
import {
  ALL_MENU_KEYS,
  MENU_KEY_TO_TAB,
  MENU_LABELS,
  menuKeyForTab,
  useMenuPermissions,
} from './aiup/menuPermissions';
const XueanEditor = lazy(() => import('./xuean/XueanEditor').then((m) => ({ default: m.XueanEditor })));
const ModePackPrepShell = lazy(() =>
  import('../classroom/mode-pack/ModePackPrepShell').then((m) => ({ default: m.ModePackPrepShell })),
);

import { useOptionalAppData } from '../../context/AppDataContext';
import { useThemeStore } from '../../store/themeStore';
import { isModePacksEnabled } from '../classroom/mode-pack/flags';
import { ModePackSegmentTypeBridge } from '../classroom/mode-pack/ModePackSegmentTypeBridge';

/** AI-UP 页面标题映射（顶栏展示当前页面名）。 */
const TITLES: Record<string, string> = {
  dashboard: '课程教学',
  classes: '我的班级',
  classes_detail: '我的班级',
  points: '我的积分',
  resources: '课程资源',
  lab: '实训工具',
  prepare: '开课备课',
  assign: '作业下发',
  review: '作业批改',
  analytics: '学情分析',
  job: '岗位分析',
  interview: '面试推荐',
  courses: '课程管理',
  assessments: '测评中心',
  homework_review: '作业批改',
  student_analytics: '学情分析',
  timetable: '课表管理',
  computer_labs: '机房管理',
  plugins: '插件中心',
  help: '帮助文档',
  live_class: '互动课堂',
  lesson_editor: '备课',
  xuean_editor: '备课',
  permissions_admin: '权限管理',
};

/** 由 AI-UP 独立页面直接渲染（自带内边距与滚动）的 tab。 */
const AIUP_PAGE_TABS = [
  'classes',
  'points',
  'resources',
  'lab',
  'prepare',
  'assign',
  'review',
  'analytics',
  'job',
  'interview',
  'permissions_admin',
];

/**
 * TeacherView is the single routing wrapper for the entire `teacher` branch of App.tsx.
 * 第二阶段：导航、顶栏、首页与各功能页均切换为 AI-UP 风格；原功能保留在「更多 / 系统」。
 */
export interface TeacherViewProps {
  [key: string]: any;
}

export function TeacherView(_props: TeacherViewProps = {}) {
  const appData = useOptionalAppData();
  const teacherTab = _props.teacherTab ?? appData?.teacherTab ?? 'dashboard';
  const teacherLayout = useThemeStore((s) => s.resolvedLayouts.teacher);

  // Keep-Alive 互动课堂保活状态
  const [hasMountedLiveClass, setHasMountedLiveClass] = useState(
    teacherTab === 'live_class' || Boolean(appData?.liveClassIsActive),
  );

  const shouldRenderLiveClass =
    hasMountedLiveClass || teacherTab === 'live_class' || Boolean(appData?.liveClassIsActive);

  useEffect(() => {
    if (shouldRenderLiveClass && !hasMountedLiveClass) {
      setHasMountedLiveClass(true);
    }
  }, [shouldRenderLiveClass, hasMountedLiveClass]);

  const pageTitle = TITLES[teacherTab] ?? (teacherTab.startsWith('admin_') ? '管理后台' : '教师工作台');

  const renderAiupPage = () => {
    switch (teacherTab) {
      case 'classes':
        return <AiupClassesPage />;
      case 'points':
        return <AiupPointsPage />;
      case 'resources':
        return <AiupResourcesPage />;
      case 'lab':
        return <AiupLabPage />;
      case 'prepare':
        return <AiupPreparePage />;
      case 'assign':
        return <AiupAssignPage />;
      case 'review':
        return <AiupReviewPage />;
      case 'analytics':
        return <AiupAnalyticsPage />;
      case 'job':
        return <AiupJobPage />;
      case 'interview':
        return <AiupInterviewPage />;
      case 'permissions_admin':
        return <PermissionAdminPage />;
      default:
        return null;
    }
  };

  const isAiupPage = AIUP_PAGE_TABS.includes(teacherTab);

  // 菜单授权守卫：未授权的模块不渲染内容，展示无权限提示；被限制时自动落到第一个可用模块
  const menuPerms = useMenuPermissions();
  const requiredMenuKey = menuKeyForTab(teacherTab);
  const isAdminOnlyTab = teacherTab === 'permissions_admin';
  // 管理员专属页（权限管理）：教师账号直接拦截，不请求接口、不显示错误提示
  const adminChecking = isAdminOnlyTab && !menuPerms.loaded;
  const adminDenied = isAdminOnlyTab && menuPerms.loaded && !menuPerms.isAdmin;
  const menuDenied =
    adminDenied || (!menuPerms.isAdmin && !!requiredMenuKey && !menuPerms.allowed.includes(requiredMenuKey));
  const setTeacherTab = appData?.setTeacherTab;

  React.useEffect(() => {
    if (!menuPerms.loaded || menuPerms.isAdmin || !menuDenied || !setTeacherTab) return;
    const firstAllowed = ALL_MENU_KEYS.find((k) => menuPerms.allowed.includes(k));
    const firstTab = firstAllowed ? MENU_KEY_TO_TAB[firstAllowed] : undefined;
    if (firstTab && firstTab !== teacherTab) setTeacherTab(firstTab);
  }, [menuPerms.loaded, menuPerms.isAdmin, menuPerms.allowed, menuDenied, setTeacherTab, teacherTab]);

  return (
    <div
      data-teacher-nav-position="left"
      data-teacher-content-width={teacherLayout.contentMaxWidth}
      data-theme-bg-canvas="teacher"
      className="flex-1 overflow-hidden flex flex-row bg-app text-main relative transition-colors duration-150"
    >
      <AiupIconNav />

      <div className="flex-1 min-w-0 overflow-hidden flex flex-col relative">
        <AiupTopBar pageTitle={pageTitle} />

        <div className="flex-1 min-h-0 overflow-hidden flex flex-col relative">
          {/* 全局授课中悬浮监控胶囊 */}
          <ActiveClassFloatingPill />

          {/* 未硬编码的插件 tab 兜底 */}
          {[
            'dashboard',
            'lesson_editor',
            'xuean_editor',
            'live_class',
            'plugins',
            'courses',
            'classes',
            'timetable',
            'admin_directory',
            'help',
            'computer_labs',
            'assessments',
            'homework_review',
            'student_analytics',
          ].includes(teacherTab) ||
          AIUP_PAGE_TABS.includes(teacherTab) ||
          teacherTab === 'classes_detail' ||
          teacherTab.startsWith('admin_') ? null : (
            <PluginTabPanel activeNavPlugin={teacherTab.includes('/') ? teacherTab.split('/')[0] : null} />
          )}

          <ModePackSegmentTypeBridge />

          <Suspense
            fallback={
              <div className="flex-1 flex flex-col items-center justify-center min-h-[400px] text-slate-400 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
                <span className="text-sm font-medium">加载视图中...</span>
              </div>
            }
          >
            {/* Keep-Alive 互动白板常驻保活容器 */}
            {shouldRenderLiveClass && (
              <div
                id="live-class-keep-alive-wrapper"
                data-testid="live-class-keep-alive-wrapper"
                style={{ display: teacherTab === 'live_class' ? 'flex' : 'none' }}
                className={`flex-grow flex-1 flex flex-col min-h-0 min-w-0 ${
                  teacherTab === 'live_class' ? '' : 'hidden'
                }`}
              >
                <LiveClassroomView />
              </div>
            )}

            {adminChecking ? (
              // 权限校验中：避免管理员专属页在权限未加载时误渲染（教师端不再弹出接口报错页）
              <div className="flex-1 flex flex-col items-center justify-center min-h-[400px] text-slate-400 gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
                <span className="text-sm font-medium">加载视图中...</span>
              </div>
            ) : menuDenied ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 p-10 text-center">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-500 flex items-center justify-center">
                  <ShieldAlert size={24} />
                </div>
                <div className="text-sm font-bold text-main">
                  {requiredMenuKey
                    ? `当前账号未开通「${MENU_LABELS[requiredMenuKey]}」功能`
                    : '当前账号无权访问该页面'}
                </div>
                <div className="text-xs text-muted max-w-md leading-relaxed">
                  {requiredMenuKey
                    ? '如需使用，请联系管理员在「权限管理」中为该账号勾选对应模块；切换回已开通的功能即可继续使用。'
                    : '该页面仅管理员账号可访问，请切换回已开通的教学功能。'}
                </div>
              </div>
            ) : teacherTab === 'dashboard' ? (
              <Dashboard />
            ) : isAiupPage ? (
              renderAiupPage()
            ) : teacherTab === 'courses' ? (
              // 课程管理内含课程编辑器：编辑器依赖 flex 父容器铺满高度，
              // 因此这里不能套 overflow-auto + padding，内边距由列表视图自己负责。
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <CourseManagement />
              </div>
            ) : (
              <div className="flex-1 min-h-0 overflow-auto p-6">
                {teacherTab === 'lesson_editor' || teacherTab === 'xuean_editor' ? (
                  isModePacksEnabled() ? (
                    <ModePackPrepShell requestedTab={teacherTab} />
                  ) : teacherTab === 'lesson_editor' ? (
                    <LessonEditorView />
                  ) : (
                    <XueanEditor />
                  )
                ) : teacherTab === 'live_class' ? null : teacherTab === 'plugins' ? (
                  <PluginView />
                ) : teacherTab === 'classes_detail' ? (
                  <ClassesView />
                ) : teacherTab === 'timetable' ? (
                  <TimetableView />
                ) : teacherTab.startsWith('admin_') ? (
                  <AdminDirectoryView initialModule={teacherTab.slice('admin_'.length)} />
                ) : teacherTab === 'computer_labs' ? (
                  <ComputerLabView />
                ) : teacherTab === 'assessments' ? (
                  <AssessmentCenter />
                ) : teacherTab === 'homework_review' ? (
                  <HomeworkReviewCenter />
                ) : teacherTab === 'student_analytics' ? (
                  <StudentAnalyticsCenter />
                ) : teacherTab === 'help' ? (
                  <HelpView />
                ) : null}
              </div>
            )}
          </Suspense>
        </div>
      </div>
    </div>
  );
}
