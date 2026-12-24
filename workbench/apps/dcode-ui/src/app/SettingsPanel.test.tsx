// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsPanel, type SettingsPanelProps } from "./SettingsPanel";

const callbacks = {
  onCreate: async () => ({ providerId: "new-provider" }),
  onCreateCustom: async () => ({ modelErrors: [] }),
  onSave: async () => undefined,
  onAddModel: async () => undefined,
  onSaveModel: async () => undefined,
  onDeleteModel: async () => undefined,
  onSetModelEnabled: async () => undefined,
  onDeleteProvider: async () => undefined,
  onTestModel: async () => ({ success: true }),
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (
    globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  localStorage.clear();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  localStorage.clear();
  vi.restoreAllMocks();
});

async function renderPanel(overrides: Partial<SettingsPanelProps> = {}) {
  const props: SettingsPanelProps = {
    loading: false,
    onRefresh: () => undefined,
    onRunCommand: () => undefined,
    ...callbacks,
    ...overrides,
  };
  await act(async () => root.render(<SettingsPanel {...props} />));
  return props;
}

function button(label: string): HTMLButtonElement {
  const match = Array.from(container.querySelectorAll("button")).find(
    (item) => (item.getAttribute("aria-label") ?? item.textContent?.trim()) === label,
  );
  if (!match) throw new Error(`Missing button: ${label}`);
  return match as HTMLButtonElement;
}

async function search(value: string) {
  const input = container.querySelector<HTMLInputElement>('input[aria-label="搜索命令"]');
  if (!input) throw new Error("Missing command search input");
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setValue?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("SettingsPanel commands", () => {
  it("renders the shared registry and disables unavailable commands with a reason", async () => {
    localStorage.setItem("dcode-settings-section:v1", "commands");
    await renderPanel();

    expect(container.querySelector("h2")?.textContent).toBe("全部命令");
    expect(container.querySelector('input[aria-label="搜索命令"]')).not.toBeNull();
    expect(button("打开日志").disabled).toBe(false);
    expect(button("Code").disabled).toBe(false);
    expect(button("对话").disabled).toBe(false);
    expect(button("工作").disabled).toBe(false);
    expect(button("终端").disabled).toBe(true);
    expect(container.textContent).toContain("未接入终端服务");
  });

  it("filters the command registry from the search field", async () => {
    localStorage.setItem("dcode-settings-section:v1", "commands");
    await renderPanel();

    await search("打开日志");

    expect(button("打开日志")).toBeDefined();
    expect(container.textContent).not.toContain("新建会话");
    expect(container.textContent).not.toContain("重新加载");
  });

  it("executes an available command by its stable id", async () => {
    localStorage.setItem("dcode-settings-section:v1", "commands");
    const onRunCommand = vi.fn();
    await renderPanel({ onRunCommand });

    await act(async () => button("放大").click());

    expect(onRunCommand).toHaveBeenCalledExactlyOnceWith("zoom-in");
  });

  it("does not execute an unavailable command", async () => {
    localStorage.setItem("dcode-settings-section:v1", "commands");
    const onRunCommand = vi.fn();
    await renderPanel({ onRunCommand });

    await act(async () => button("终端").click());

    expect(onRunCommand).not.toHaveBeenCalled();
  });

  it("opens directly requested about and diagnostics settings sections", async () => {
    localStorage.setItem("dcode-settings-section:v1", "providers");
    const props = await renderPanel();

    await act(async () => {
      root.render(
        <SettingsPanel {...props} requestedSettingsSection={{ nonce: 1, section: "about" }} />,
      );
    });
    expect(container.querySelector("h2")?.textContent).toBe("关于");

    await act(async () => {
      root.render(
        <SettingsPanel
          {...props}
          requestedSettingsSection={{ nonce: 2, section: "diagnostics" }}
        />,
      );
    });
    expect(container.querySelector("h2")?.textContent).toBe("诊断");
  });

  it("switches to commands and clears the query for every requested nonce", async () => {
    localStorage.setItem("dcode-settings-section:v1", "providers");
    const props = await renderPanel();
    expect(container.querySelector("h2")?.textContent).toBe("模型");

    await act(async () => {
      root.render(<SettingsPanel {...props} requestedCommandSection={{ nonce: 1 }} />);
    });
    expect(container.querySelector("h2")?.textContent).toBe("全部命令");

    await search("打开日志");
    await act(async () => button("关于").click());
    expect(container.querySelector('input[aria-label="搜索命令"]')).toBeNull();

    await act(async () => {
      root.render(<SettingsPanel {...props} requestedCommandSection={{ nonce: 2 }} />);
    });
    expect(container.querySelector("h2")?.textContent).toBe("全部命令");
    expect(container.querySelector<HTMLInputElement>('input[aria-label="搜索命令"]')?.value).toBe(
      "",
    );
    expect(button("新建会话")).toBeDefined();
  });
});
