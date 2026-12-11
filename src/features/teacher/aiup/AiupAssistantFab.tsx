import React from 'react';
import { useAppData } from '../../../context/AppDataContext';

/**
 * AI 助手「泰睿」右下角浮卡 —— 静态占位，点击弹提示。
 */
export function AiupAssistantFab() {
  const { addToast } = useAppData();

  return (
    <div
      className="aiup-robot"
      role="button"
      tabIndex={0}
      aria-label="AI 助手泰睿"
      onClick={() => addToast('AI 助手', '智能教学助手「泰睿」尚未接入，当前为静态占位。', 'info')}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') addToast('AI 助手', '智能教学助手尚未接入。', 'info');
      }}
    >
      <span className="aiup-robot-face">🤖</span>
      <span>
        <div className="aiup-robot-name">泰睿</div>
        <div className="aiup-robot-sub">随时问我</div>
      </span>
    </div>
  );
}
