import React from 'react';

/**
 * AI-UP 风格顶部栏（精简版）。
 * 品牌与菜单展开/收缩已移到左侧导航栏；右上角的通知 / 可用积分 / 赛道切换属于未接入能力，已移除。
 */
export function AiupTopBar({ pageTitle }: { pageTitle: string }) {
  return (
    <div className="aiup-topbar">
      <span className="aiup-topbar-page">{pageTitle}</span>
    </div>
  );
}
