import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HomeView } from "./HomeView";

describe("HomeView", () => {
  it("renders the project title, composer slot and three quick starts", () => {
    const onQuickStart = vi.fn();
    const html = renderToStaticMarkup(
      <HomeView
        projectName="caope"
        projectPath="D:/projects/caope"
        branch="main"
        onQuickStart={onQuickStart}
      >
        <textarea aria-label="任务输入" />
      </HomeView>,
    );

    expect(html).toContain("想在");
    expect(html).toContain("caope");
    expect(html).toContain("里做点什么？");
    expect(html).toContain("描述任务，输入 @ 引用文件，/ 使用命令");
    expect(html).toContain("理解项目");
    expect(html).toContain("审查改动");
    expect(html).toContain("修复错误");
    expect(html).toContain("main");
    expect(html).toContain('data-context="branch"');
    expect(html).toContain('width="40"');
    expect(html).toContain('height="40"');
    expect(html).toContain('aria-label="任务输入"');
    expect(onQuickStart).not.toHaveBeenCalled();
  });

  it("uses the no-project title and exposes an open-folder action", () => {
    const onOpenFolder = vi.fn();
    const html = renderToStaticMarkup(
      <HomeView onOpenFolder={onOpenFolder} onQuickStart={() => undefined}>
        <textarea aria-label="任务输入" />
      </HomeView>,
    );

    expect(html).toContain("今天想做点什么？");
    expect(html).toContain("打开文件夹");
    expect(html).not.toContain("main");
    expect(onOpenFolder).not.toHaveBeenCalled();
  });

  it("marks long project names with the full path for hover", () => {
    const html = renderToStaticMarkup(
      <HomeView
        projectName="a-very-long-project-name"
        projectPath="D:/projects/a-very-long-project-name"
        onQuickStart={() => undefined}
      >
        <textarea aria-label="任务输入" />
      </HomeView>,
    );

    expect(html).toContain('title="D:/projects/a-very-long-project-name"');
    expect(html).toContain("a-very-long-project-name");
  });

  it("does not invent branch or project switching controls", () => {
    const html = renderToStaticMarkup(
      <HomeView
        projectName="caope"
        projectPath="D:/projects/caope"
        branch="phase/26-ui-redesign"
        onQuickStart={() => undefined}
      >
        <textarea aria-label="任务输入" />
      </HomeView>,
    );

    const branch = html.match(/<span class="home-context-item"[^>]*data-context="branch"[\s\S]*?<\/span>/)?.[0];
    expect(branch).toBeTruthy();
    expect(branch).not.toContain("<button");
    expect(branch).not.toContain("chevron");
  });
});
