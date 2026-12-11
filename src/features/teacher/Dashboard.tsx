import React from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import { useAppData } from '../../context/AppDataContext';
import { AiupTeachingOverview } from './aiup/AiupTeachingOverview';
import { AiupActiveCourses } from './aiup/AiupActiveCourses';
import { AiupAssistantFab } from './aiup/AiupAssistantFab';

/**
 * 教师端「教学工作台」首页（AI-UP 风格完整版）。
 * 数据来自 AppDataContext；缺失能力（开课向导等）点击弹提示。
 */
export function Dashboard() {
  const { approvals, setTeacherTab, addToast } = useAppData();
  const pending = approvals.length;

  return (
    <div className="aiup-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">教学工作台</h1>
          <button
            type="button"
            className="aiup-btn aiup-btn-secondary"
            onClick={() => addToast('开设课程', '开课向导尚未接入，请从「更多 / 系统 → 课程管理」新建课程。', 'info')}
          >
            <Plus size={15} />
            开设课程
          </button>
        </div>

        {/* 宣传大卡：让每一份作品，得到回应 */}
        <section className="aiup-promo">
          <div className="aiup-promo-main">
            <div className="aiup-promo-label">有作品在等待你的反馈</div>
            <h2 className="aiup-promo-title">
              让每一份作品，
              <br />
              得到回应。
            </h2>
            <p className="aiup-promo-sub">
              {pending > 0 ? `${pending} 份作品待复核，查看学生的思考与过程。` : '暂无待复核作品，继续保持高效教学节奏。'}
            </p>
            <button type="button" className="aiup-btn aiup-btn-primary" onClick={() => setTeacherTab('review')}>
              开始复核
              <ArrowRight size={15} />
            </button>
          </div>
          <div className="aiup-promo-art">
            <img src="/aiup/promo-glass.png" alt="" aria-hidden="true" />
          </div>
          <span className="aiup-promo-code">TEACHING / 01</span>
        </section>

        <AiupTeachingOverview />
        <AiupActiveCourses />
      </div>

      <AiupAssistantFab />
    </div>
  );
}
