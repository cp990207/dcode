import type { ReactNode } from "react";
import { BrandMark } from "../components/BrandMark";
import { Icon } from "../components/Icon";

export interface QuickStartPrompt {
  id: "understand" | "review" | "fix";
  label: string;
  prompt: string;
}

export const QUICK_START_PROMPTS: QuickStartPrompt[] = [
  {
    id: "understand",
    label: "理解项目",
    prompt: "请梳理当前项目的启动入口、模块职责和主要调用链，列出关键文件。",
  },
  {
    id: "review",
    label: "审查改动",
    prompt: "请检查当前未提交的改动，按严重程度列出问题、对应位置和验证建议。",
  },
  {
    id: "fix",
    label: "修复错误",
    prompt: "请根据下面的报错定位原因，给出最小修复方案和验证步骤。",
  },
];

export function HomeView({
  projectName,
  projectPath,
  branch,
  hasProject = Boolean(projectPath),
  onOpenFolder,
  onQuickStart,
  children,
}: {
  projectName?: string;
  projectPath?: string;
  branch?: string;
  hasProject?: boolean;
  onOpenFolder?: () => void;
  onQuickStart: (prompt: QuickStartPrompt) => void;
  children: ReactNode;
}) {
  const title = hasProject ? (
    <>
      想在 <strong title={projectPath}>{projectName || "当前项目"}</strong> 里做点什么？
    </>
  ) : (
    "今天想做点什么？"
  );

  return (
    <section className="home-view" aria-label="Code 新会话首页">
      <div className="home-content">
        <BrandMark className="home-brand-mark" size={40} />
        <h1 className="home-title">{title}</h1>
        <div className="home-composer-slot" data-placeholder="描述任务，输入 @ 引用文件，/ 使用命令">
          {children}
        </div>
        <div className="home-context-row">
          {hasProject ? (
            <>
              <span className="home-context-item" title={projectPath} data-context="project">
                <Icon name="folder" size={15} />
                <span>{projectName || "当前项目"}</span>
              </span>
              {branch ? (
                <span className="home-context-item" title={`当前分支：${branch}`} data-context="branch">
                  <Icon name="branch" size={15} />
                  <span>{branch}</span>
                </span>
              ) : null}
            </>
          ) : (
            <button type="button" className="home-open-folder" onClick={onOpenFolder}>
              <Icon name="folder" size={15} />
              打开文件夹
            </button>
          )}
        </div>
        <div className="home-quick-start">
          <h2>快速开始</h2>
          <div className="home-quick-grid">
            {QUICK_START_PROMPTS.map((item) => (
              <button
                key={item.id}
                type="button"
                className="home-quick-item"
                onClick={() => onQuickStart(item)}
              >
                <Icon
                  name={item.id === "understand" ? "layers" : item.id === "review" ? "review" : "bug"}
                  size={15}
                />
                <span>{item.label}</span>
                <Icon name="chevron-right" size={12} className="home-quick-arrow" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
