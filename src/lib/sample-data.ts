import { DEFAULT_NATIVE_SUPPORT_LANGUAGE } from '@/lib/i18n';
import type { InterviewConfig, UiLocale } from '@/lib/types';

export interface SampleInterviewPreset {
  id: string;
  label: string;
  shortLabel: string;
  config: InterviewConfig;
}

export const DEFAULT_INTERVIEW_CONFIG: InterviewConfig = {
  targetRole: '',
  company: '',
  seniority: 'mid',
  interviewType: 'technical',
  style: 'rigorous',
  language: 'en-US',
  maxRounds: 6,
  resumeText: '',
  jobDescription: '',
  nonNativeCoach: {
    enabled: false,
    nativeLanguage: DEFAULT_NATIVE_SUPPORT_LANGUAGE,
    autoFeedback: true,
  },
};

const EN_PRESETS: SampleInterviewPreset[] = [
  {
    id: 'frontend-senior',
    label: 'Senior Frontend Engineer (React / Next.js)',
    shortLabel: 'Frontend',
    config: {
      targetRole: 'Senior Frontend Engineer',
      company: 'Cloud Collaboration SaaS',
      seniority: 'senior',
      interviewType: 'technical',
      style: 'rigorous',
      language: 'en-US',
      maxRounds: 6,
      resumeText: `Alex Lin · Senior Frontend Engineer (5+ years)
Stack: TypeScript, React 18/19, Next.js App Router, Tailwind CSS, WebSockets, Canvas/WebRTC, Vite, Playwright

Experience:
1. Real-Time Collaborative Docs Platform (Tech Lead, 2023 – Present)
- Re-architected the rich-text editor rendering pipeline using windowing and incremental CRDT merges, cutting initial load of 100k-word docs from 2.4s to 480ms.
- Built a lightweight frontend observability SDK (error grouping, Core Web Vitals, slow API tracing), reducing production crash rate by 42%.
- Led a 4-engineer squad migrating legacy SPA pages to Next.js App Router and an accessible design system.

2. Cloud Observability Console (Frontend Engineer, 2021 – 2023)
- Implemented high-frequency log streaming and distributed trace topology graphs without UI jank under 2,000+ events/sec WebSocket bursts.
- Drove strict TypeScript adoption and Playwright E2E coverage, cutting release regressions by 35%.`,
      jobDescription: `Responsibilities:
1. Architect high-throughput AI web applications with streaming SSE/WebSocket UX and multimodal voice interactions.
2. Optimize browser rendering, bundle size, and perceived latency across complex interactive workspaces.
3. Raise frontend testing, accessibility, and engineering standards across the team.

Qualifications:
- 4+ years of production experience with TypeScript, React, and Next.js.
- Deep grasp of browser internals, state synchronization, and real-time performance tuning.`,
    },
  },
  {
    id: 'backend-architect',
    label: 'Staff Backend Engineer (Go / Distributed Systems)',
    shortLabel: 'Backend',
    config: {
      targetRole: 'Staff Backend Engineer',
      company: 'FinTech Ledger Platform',
      seniority: 'staff',
      interviewType: 'system-design',
      style: 'challenging',
      language: 'en-US',
      maxRounds: 6,
      resumeText: `Jordan Chen · Staff Backend Engineer (7 years)
Stack: Go, Java, PostgreSQL, Redis, Kafka, Kubernetes, gRPC

Experience:
1. Real-Time Payment Clearing Gateway (Principal Contributor, 2022 – Present)
- Redesigned the asynchronous settlement pipeline, scaling peak throughput from 8k TPS to 35k TPS while holding P99 latency under 28ms.
- Engineered idempotent state machines and automated reconciliation jobs, eliminating duplicate ledger entries during traffic spikes.

2. Multi-Tenant Notification Platform (2019 – 2022)
- Designed tiered rate limiting, circuit breakers, and dead-letter replay tooling, maintaining 99.99% core SLA.`,
      jobDescription: `Responsibilities:
- Design fault-tolerant distributed financial and messaging services at global scale.
- Solve hot-partition caching, event ordering, and zero-downtime schema migration challenges.
- Lead incident postmortems and capacity planning for 10x growth.`,
    },
  },
  {
    id: 'ai-pm',
    label: 'AI Product Manager (LLM Workflows)',
    shortLabel: 'AI PM',
    config: {
      targetRole: 'AI Product Manager',
      company: 'Enterprise Agent Studio',
      seniority: 'mid',
      interviewType: 'product',
      style: 'friendly',
      language: 'en-US',
      maxRounds: 5,
      resumeText: `Maya Zhou · AI Product Manager (4 years)
Focus: Enterprise RAG, Agentic Workflows, Voice Multimodal UX

Experience:
1. Enterprise Support Copilot (Product Lead, 2023 – Present)
- Launched retrieval-augmented troubleshooting and seamless human handoff workflows, raising first-contact resolution from 41% to 68%.
- Built offline evaluation datasets and bad-case triage loops with ML engineers, cutting hallucination rates by 50%.

2. B2B Workflow Automation SaaS (2021 – 2023)
- Redesigned visual workflow builder and RBAC onboarding, lifting weekly active team retention by 14%.`,
      jobDescription: `Responsibilities:
- Define product strategy, latency/cost trade-offs, and evaluation metrics for LLM-powered assistants.
- Partner with engineering and design to ship reliable voice and text agent experiences.`,
    },
  },
];

const ZH_TW_PRESETS: SampleInterviewPreset[] = [
  {
    id: 'frontend-senior',
    label: '資深前端工程師 (React / Next.js)',
    shortLabel: '資深前端',
    config: {
      targetRole: '資深前端工程師',
      company: '雲端協作 SaaS 團隊',
      seniority: 'senior',
      interviewType: 'technical',
      style: 'rigorous',
      language: 'zh-TW',
      maxRounds: 6,
      resumeText: `林曉東 · 資深前端工程師（5 年經驗）
技術棧：TypeScript, React 18/19, Next.js App Router, Tailwind CSS, WebSockets, Canvas/WebRTC, Vite, Playwright

核心經歷：
1. 即時協同文件平台（前端技術負責人，2023.03 – 至今）
- 主導富文本協同編輯器效能優化，透過虛擬捲動與增量 CRDT 合併，將 10 萬字大型文件的首次渲染時間從 2.4 秒降至 480ms。
- 設計並落地前端可觀測性 SDK（錯誤聚合、Core Web Vitals 監控、慢請求追蹤），線上當機率下降 42%。
- 帶領 4 人前端小組完成 Next.js App Router 架構升級與無障礙設計系統重構。

2. 雲原生觀測控制台產品（前端工程師，2021.05 – 2023.02）
- 負責高頻日誌串流與分散式追蹤拓撲圖開發，解決每秒 2,000+ WebSocket 訊息造成的介面卡頓問題。
- 推動團隊導入 TypeScript 嚴格模式與 Playwright E2E 自動化測試，版本回歸缺陷率減少 35%。`,
      jobDescription: `工作職責：
1. 負責 AI Web 互動產品的核心架構設計與高品質研發；
2. 解決大規模即時資料渲染、串流回應（SSE / WebSocket）與語音多模態互動的效能瓶頸；
3. 推動前端工程化規範、自動化測試與團隊技術升級。`,
    },
  },
  {
    id: 'backend-architect',
    label: '資深後端工程師 (Go / 分散式系統)',
    shortLabel: '後端架構',
    config: {
      targetRole: '資深後端工程師',
      company: '高併發金融科技平台',
      seniority: 'staff',
      interviewType: 'system-design',
      style: 'challenging',
      language: 'zh-TW',
      maxRounds: 6,
      resumeText: `陳思遠 · 資深後端工程師（7 年經驗）
技術棧：Go, Java, PostgreSQL, Redis, Kafka, Kubernetes, gRPC

核心經歷：
1. 即時支付清算核心閘道（核心架構研發，2022.08 – 至今）
- 重構清結算非同步流水線，峰值吞吐量由 8k TPS 提升至 35k TPS，P99 延遲穩定維持在 28ms 以內。
- 基於分散式交易狀態機與冪等鍵設計自動對帳補償機制，消除尖峰流量期間的重複入帳風險。

2. 多租戶訊息推播中台（2019.04 – 2022.07）
- 設計分級限流、熔斷器與死信佇列重放機制，保障核心鏈路全年可用性達 99.99%。`,
      jobDescription: `工作職責：
- 負責高可用分散式核心服務設計與容量規劃；
- 解決高併發情境下的快取一致性、事件排序與零停機資料庫架構演進問題。`,
    },
  },
  {
    id: 'ai-pm',
    label: 'AI 產品經理 (LLM / Agent 工作流)',
    shortLabel: 'AI 產品',
    config: {
      targetRole: 'AI 產品經理',
      company: '企業級智慧體工作流平台',
      seniority: 'mid',
      interviewType: 'product',
      style: 'friendly',
      language: 'zh-TW',
      maxRounds: 5,
      resumeText: `周予安 · AI 產品經理（4 年經驗）
專注領域：企業知識庫 RAG、Agent 工作流、語音多模態體驗

核心經歷：
1. 企業智慧客服 Copilot（產品負責人，2023.06 – 至今）
- 從 0 到 1 規劃知識庫檢索增強與無縫轉接真人流程，一次性解決率從 41% 提升至 68%。
- 與演算法團隊建立離線評測集與 Bad Case 追蹤閉環，將模型幻覺率降低 50%。

2. B2B 流程自動化 SaaS（2021.03 – 2023.05）
- 改版視覺化工作流畫布與權限引導流程，付費團隊週留存率提升 14%。`,
      jobDescription: `工作職責：
- 負責大型語言模型對話與智慧體產品的需求定義、延遲與推理成本權衡及指標體系建置；
- 協同工程與設計團隊打造流暢可靠的語音與文字產品體驗。`,
    },
  },
];

const ZH_CN_PRESETS: SampleInterviewPreset[] = [
  {
    id: 'frontend-senior',
    label: '高级前端工程师 (React / Next.js)',
    shortLabel: '高级前端',
    config: {
      targetRole: '高级前端工程师',
      company: '云端协作 SaaS 团队',
      seniority: 'senior',
      interviewType: 'technical',
      style: 'rigorous',
      language: 'zh-CN',
      maxRounds: 6,
      resumeText: `林晓东 · 高级前端工程师（5年经验）
技术栈：TypeScript, React 18/19, Next.js, Tailwind CSS, WebSockets, Canvas/WebRTC, Vite, Playwright

核心经历：
1. 某协同文档平台（高级前端负责人，2023.03 - 至今）
- 主导富文本协同编辑器的性能优化，将 10 万字大型文档的首次渲染时间从 2.4s 降低到 480ms（虚拟列表 + 增量 CRDT 合并）。
- 设计并落地前端可观测性 SDK（错误聚合、Core Web Vitals 监控、慢请求追踪），线上崩溃率下降 42%。
- 带领 4 人前端小组完成 Next.js App Router 架构升级与组件库重构。

2. 某云原生控制台产品（前端工程师，2021.05 - 2023.02）
- 负责实时日志流与链路拓扑可视化页面开发，解决高频 WebSocket 消息导致的 UI 卡顿问题。
- 推动团队接入 TypeScript 严格模式与自动化 E2E 测试，发布回归缺陷率减少 35%。`,
      jobDescription: `岗位职责：
1. 负责 AI 时代 Web 交互产品的核心架构设计与高质量研发；
2. 解决大规模实时数据渲染、流式响应（SSE/WebSocket）与音视频交互下的性能瓶颈；
3. 主导前端工程化规范、质量体系与团队技术升级。`,
    },
  },
  {
    id: 'backend-architect',
    label: '资深后端工程师 (Go / 分布式系统)',
    shortLabel: '后端架构',
    config: {
      targetRole: '资深后端工程师',
      company: '高并发金融科技平台',
      seniority: 'senior',
      interviewType: 'system-design',
      style: 'challenging',
      language: 'zh-CN',
      maxRounds: 6,
      resumeText: `陈思远 · 资深后端工程师（6年经验）
技术栈：Go, Java, PostgreSQL, Redis, Kafka, Kubernetes, gRPC

核心经历：
1. 实时支付清算核心网关（核心研发，2022.08 - 至今）
- 重构清结算异步流水线，峰值吞吐从 8k TPS 提升至 35k TPS，P99 延迟稳定在 28ms 以内。
- 基于分布式事务状态机与幂等键设计对账补偿体系，消除大促期间重复入账风险。`,
      jobDescription: `岗位职责：
- 负责高可用分布式核心服务设计与容量规划；
- 解决高并发场景下的缓存一致性、消息积压与数据库分库分表问题。`,
    },
  },
  {
    id: 'ai-pm',
    label: 'AI 产品经理 (大模型应用)',
    shortLabel: 'AI 产品',
    config: {
      targetRole: 'AI 产品经理',
      company: '智能体工作流平台',
      seniority: 'mid',
      interviewType: 'product',
      style: 'friendly',
      language: 'bilingual-en-zh',
      maxRounds: 5,
      resumeText: `周予安 · AI 产品经理（4年经验）
方向：企业知识库 RAG、Agent 工作流、语音多模态交互

核心经历：
1. 企业智能客服 Copilot（产品负责人，2023.06 - 至今）
- 从 0 到 1 规划知识库检索增强与人工接管机制，一次性解决率从 41% 提升至 68%。
- 建立离线评测集与 Bad Case 闭环，联合算法团队将幻觉率降低 50%。`,
      jobDescription: `岗位职责：
- 负责大模型对话与智能体产品的需求定义、体验闭环与指标体系建设；
- 平衡模型效果、响应延迟与推理成本，推动产品商业化落地。`,
    },
  },
];

const JA_PRESETS: SampleInterviewPreset[] = [
  {
    id: 'frontend-senior',
    label: 'シニアフロントエンドエンジニア (React / Next.js)',
    shortLabel: 'フロントエンド',
    config: {
      targetRole: 'シニアフロントエンドエンジニア',
      company: 'クラウドコラボレーション SaaS',
      seniority: 'senior',
      interviewType: 'technical',
      style: 'rigorous',
      language: 'ja-JP',
      maxRounds: 6,
      resumeText: `佐藤 健太 · シニアフロントエンドエンジニア（経験5年）
技術スタック: TypeScript, React 18/19, Next.js App Router, Tailwind CSS, WebSockets, Playwright

主な実績:
1. リアルタイム共同編集ドキュメント基盤（リード担当・2023年〜現在）
- 仮想スクロールと差分CRDTマージを導入し、10万語規模のドキュメント初期描画を2.4秒から480msへ短縮。
- Core Web Vitalsとエラー集約SDKを内製し、本番クラッシュ率を42%削減。`,
      jobDescription: `業務内容:
- ストリーミング応答や音声インタラクションを備えたAI Webプロダクトの設計・開発。
- 大規模リアルタイムUIのパフォーマンス最適化とフロントエンド品質基盤の推進。`,
    },
  },
  {
    id: 'backend-architect',
    label: 'スタッフバックエンドエンジニア (Go / 分散システム)',
    shortLabel: 'バックエンド',
    config: {
      targetRole: 'スタッフバックエンドエンジニア',
      company: '決済プラットフォーム',
      seniority: 'staff',
      interviewType: 'system-design',
      style: 'challenging',
      language: 'ja-JP',
      maxRounds: 6,
      resumeText: `高橋 翔 · バックエンドエンジニア（経験6年）
技術スタック: Go, PostgreSQL, Redis, Kafka, Kubernetes, gRPC

主な実績:
- 非同期決済パイプラインを再設計し、ピークスループットを8k TPSから35k TPSへ向上（P99レイテンシ28ms以下）。
- 冪等キーと分散トランザクション状態管理により二重計上リスクを解消。`,
      jobDescription: `業務内容:
- 高可用分散マイクロサービスのアーキテクチャ設計・キャパシティプランニング。`,
    },
  },
  {
    id: 'ai-pm',
    label: 'AI プロダクトマネージャー (LLM / Agent)',
    shortLabel: 'AI PM',
    config: {
      targetRole: 'AI プロダクトマネージャー',
      company: 'エンタープライズ AI プラットフォーム',
      seniority: 'mid',
      interviewType: 'product',
      style: 'friendly',
      language: 'ja-JP',
      maxRounds: 5,
      resumeText: `鈴木 美咲 · AI プロダクトマネージャー（経験4年）
領域: エンタープライズ RAG、エージェントワークフロー、音声マルチモーダルUX

主な実績:
- 社内サポートCopilotを立ち上げ、一次解決率を41%から68%へ改善。
- オフライン評価セット構築によりハルシネーション率を50%低減。`,
      jobDescription: `業務内容:
- LLM製品の要件定義、応答速度と推論コストの最適化、KPI設計をリード。`,
    },
  },
];

export const SAMPLE_PRESETS: SampleInterviewPreset[] = EN_PRESETS;

export function getSamplePresets(locale: UiLocale): SampleInterviewPreset[] {
  switch (locale) {
    case 'zh-TW':
      return ZH_TW_PRESETS;
    case 'zh-CN':
      return ZH_CN_PRESETS;
    case 'ja':
      return JA_PRESETS;
    case 'en':
    default:
      return EN_PRESETS;
  }
}
