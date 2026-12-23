import React from 'react';
import { Cloud, Wrench } from 'lucide-react';

/** 实训平台：第一版仅保留与教师端一致的卡片视觉，不提供教师配置能力。 */
export function StudentLabPlaceholderPage() {
  return (
    <div className="aiup-page" data-testid="student-lab-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">实训平台</h1>
        </div>
        <div className="aiup-card aiup-card-pad">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <Wrench size={22} />
            </span>
            <div>
              <h3 className="aiup-section-title mb-1">实训工具准备中</h3>
              <p className="m-0 text-sm leading-6 text-slate-500">
                教师推送的实训案例和项目任务可在「课程资源」中完成；独立实训工具入口将在后续版本接入。
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** 我的积分：学生侧仅做安全占位，不展示教师分配、学生搜索和班级管理表格。 */
export function StudentPointsPlaceholderPage() {
  return (
    <div className="aiup-page" data-testid="student-points-page">
      <div className="aiup-page-stack">
        <div className="aiup-page-title-row">
          <h1 className="aiup-page-title">我的积分</h1>
        </div>

        <div className="aiup-card aiup-card-pad">
          <div className="text-[13px] text-slate-500">我的可用积分</div>
          <div className="mt-1 text-[44px] font-black leading-none text-slate-900">
            0 <span className="text-[15px] font-semibold text-slate-500">积分</span>
          </div>
          <div className="mt-2 text-xs leading-5 text-slate-500">
            积分余额、来源明细和班级维度数据将在后续版本接入。
          </div>
        </div>

        <div className="aiup-card aiup-card-pad">
          <h3 className="aiup-section-title flex items-center gap-2">
            <Cloud size={17} />
            积分明细
          </h3>
          <div className="py-10 text-center text-sm text-slate-500">暂无积分流水</div>
        </div>
      </div>
    </div>
  );
}
