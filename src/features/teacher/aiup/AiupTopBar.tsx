import React from 'react';
import { Bell, ChevronDown, Rocket } from 'lucide-react';
import { useAppData } from '../../../context/AppDataContext';

/**
 * AI-UP 风格顶部栏。
 * 左侧品牌 + 当前页面名；右侧通知 / 可用积分 / 赛道切换。
 * 未接入的能力（通知中心、积分钱包、赛道切换）点击弹提示。
 */
export function AiupTopBar({ pageTitle }: { pageTitle: string }) {
  const { addToast, teacherTab, setTeacherTab } = useAppData();

  return (
    <div className="aiup-topbar">
      <button
        type="button"
        className="aiup-topbar-icon"
        aria-label="回到首页"
        title="回到首页"
        style={{ width: 'auto', paddingLeft: 0 }}
        onClick={() => setTeacherTab('dashboard')}
      >
        <span className="aiup-logo-mark" />
      </button>
      <span className="aiup-logo-text">AIUP 3.0</span>
      <span className="aiup-topbar-page">{pageTitle}</span>

      <span className="aiup-topbar-spacer" />

      <button
        type="button"
        className="aiup-topbar-icon"
        aria-label="通知"
        title="通知"
        onClick={() => addToast('通知中心', '消息通知中心尚未接入，当前为静态占位。', 'info')}
      >
        <Bell size={18} />
      </button>

      <button
        type="button"
        className="aiup-points-chip"
        onClick={() => addToast('可用积分', '积分钱包尚未接入，当前为静态占位。', 'info')}
      >
        可用积分 <b>0</b>
      </button>

      <button
        type="button"
        className="aiup-track-select"
        onClick={() => addToast('赛道切换', '赛道切换尚未接入，当前固定为 AIGC。', 'info')}
      >
        <Rocket size={14} />
        赛道 AIGC
        <ChevronDown size={14} />
      </button>

      {/* 保持 teacherTab 引用，避免未使用告警 */}
      <span style={{ display: 'none' }} data-active-tab={teacherTab} />
    </div>
  );
}
