import React from 'react';
import { Sparkles } from 'lucide-react';
import { useAppData } from '../../../context/AppDataContext';

function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return '早上好';
  if (hour >= 12 && hour < 14) return '中午好';
  if (hour >= 14 && hour < 19) return '下午好';
  return '晚上好';
}

function todayText(): string {
  const now = new Date();
  const week = ['日', '一', '二', '三', '四', '五', '六'][now.getDay()];
  return `${now.getFullYear()} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日 · 星期${week}`;
}

export function AiupWelcomeBanner() {
  const { session } = useAppData();
  const name = session?.name || session?.username || '老师';
  const now = new Date();

  return (
    <section className="aiup-welcome">
      <div>
        <h2 className="aiup-welcome-title">
          {greeting(now.getHours())}，{name}，欢迎回来 👋
        </h2>
        <p className="aiup-welcome-sub">
          {todayText()} · 今天也要元气满满地开展教学哦
        </p>
      </div>
      <div className="aiup-welcome-art" aria-hidden="true">
        <Sparkles size={52} />
      </div>
    </section>
  );
}
