export async function runPanelsStatusbar(ctx) {
  const {
    page,
    log,
    join,
    SERVER_BASE,
    ARTIFACT_DIR,
    UI_VERSION,
    UI_PHASE,
    waitForSessionReady,
    assertLiveDetailLayout,
    assertInteractionPanelLayout,
    assertPopoverAnchored,
    assertDialogLayout,
  } = ctx;

// BEGIN LEGACY panels-statusbar
    log("设置页导航与返回");
    await page.locator('.mode-rail-footer-button[aria-label="设置"]').click();
    await page.waitForSelector(".settings-layout", { timeout: 10000 });
    for (const label of ["模型", "关于", "诊断", "全部命令"]) {
      if (!(await page.locator(".settings-nav-item", { hasText: label }).count())) {
        throw new Error(`设置导航缺少：${label}`);
      }
    }
    await page.locator(".settings-nav-item", { hasText: "关于" }).click();
    await page.waitForSelector(".about-card .about-row", { timeout: 10000 });
    const aboutText = await page.locator(".about-card").innerText();
    if (!aboutText.includes(`v${UI_VERSION}`)) throw new Error(`关于页版本未更新：${aboutText}`);
    if (!aboutText.includes(UI_PHASE)) throw new Error(`关于页缺少产品阶段：${aboutText}`);

    log("Provider 模板选择与摘要");
    await page.locator(".settings-nav-item", { hasText: "模型" }).click();
    await page.getByRole("button", { name: "添加 Provider", exact: true }).click();
    await page.waitForSelector(".provider-template-select select", { timeout: 10000 });
    const templateOptions = await page
      .locator(".provider-template-select select option")
      .allInnerTexts();
    const groupLabels = await page
      .locator(".provider-template-select optgroup")
      .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("label") ?? ""));
    for (const vendor of ["Kimi", "MiniMax", "GLM", "DeepSeek"]) {
      if (!groupLabels.includes(vendor)) throw new Error(`常用模板缺少厂商：${vendor}`);
    }
    if (templateOptions.length < 30) {
      throw new Error(`模板选项不足：${templateOptions.length}`);
    }
    await page.locator(".provider-template-select select").selectOption("bigmodel-api");
    const selectedPreset = await page.locator(".provider-template-summary").innerText();
    if (!selectedPreset.includes("open.bigmodel.cn/api/anthropic")) {
      throw new Error(`GLM 套餐端点未展示：${selectedPreset}`);
    }
    if (!selectedPreset.includes("获取 API Key")) {
      throw new Error(`模板摘要缺少获取 Key 链接：${selectedPreset}`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "provider-presets.png") });
    await page.getByRole("button", { name: "关闭添加表单" }).click();
    const providerRows = await page.locator(".provider-item").count();
    if (providerRows !== 1) {
      throw new Error(`Provider 列表应只显示用户添加的 1 项，实际 ${providerRows}`);
    }
    const providerText = await page.locator(".provider-list").innerText();
    if (providerText.includes("账户") || providerText.includes("内置")) {
      throw new Error(`Provider 列表仍包含账户/内置条目：${providerText}`);
    }

    await page.locator(".settings-nav-item", { hasText: "诊断" }).click();
    await page.waitForSelector(".diagnostics-actions", { timeout: 10000 });
    await page.screenshot({ path: join(ARTIFACT_DIR, "settings-diagnostics.png") });
    await page.getByRole("button", { name: "返回", exact: true }).click();
    await page.waitForSelector(".home-view", { timeout: 10000 });

    log("上下文浮层结构与锚定");
    await page.goto(`${SERVER_BASE}/?popover=context`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".session-insights-popover", { timeout: 30000 });
    const contextPopover = await page.evaluate(() => {
      const panel = document.querySelector(".session-insights-popover");
      const meter = document.querySelector(".context-meter");
      if (!panel || !meter) throw new Error("缺少上下文浮层或触发器");
      const panelRect = panel.getBoundingClientRect();
      const meterRect = meter.getBoundingClientRect();
      const subagents = panel.querySelector(".insights-subagents");
      const summary = panel.querySelector("[data-si-context-summary]");
      return {
        environment: panel.querySelector(".insights-environment")?.textContent ?? "",
        segments: panel.querySelectorAll(".insights-composition-segment").length,
        columns: panel.querySelectorAll(".insights-delta-column").length,
        stats: panel.querySelector(".insights-stats")?.textContent ?? "",
        summary: summary?.textContent ?? "",
        summaryRows: summary?.querySelectorAll(".cp-row").length ?? 0,
        summaryAfterSubagents: Boolean(
          subagents && summary && (subagents.compareDocumentPosition(summary) & Node.DOCUMENT_POSITION_FOLLOWING),
        ),
        nestedDialogs: panel.querySelectorAll('[role="dialog"]').length,
        width: Math.round(panelRect.width),
        radius: getComputedStyle(panel).borderRadius,
        gap: Math.round(meterRect.top - panelRect.bottom),
        header: panel.querySelector(".insights-context-head")?.textContent ?? "",
      };
    });
    if (!contextPopover.environment.trim()) {
      throw new Error("上下文浮层缺少环境路径");
    }
    if (contextPopover.segments < 3 || contextPopover.columns !== 20) {
      throw new Error(`上下文分段条数量异常：${contextPopover.segments}`);
    }
    if (contextPopover.width !== 360 || contextPopover.radius !== "14px") {
      throw new Error(`上下文浮层尺寸异常：${contextPopover.width}/${contextPopover.radius}`);
    }
    if (contextPopover.gap < 4 || contextPopover.gap > 16) {
      throw new Error(`上下文浮层未锚定在触发器上方：gap=${contextPopover.gap}`);
    }
    if (!contextPopover.header.includes("235.8k") || !contextPopover.header.includes("23.6%")) {
      throw new Error(`上下文头部读数异常：${contextPopover.header}`);
    }
    for (const label of ["118", "14", "4", "1"]) {
      if (!contextPopover.stats.includes(label)) {
        throw new Error(`上下文统计缺少 ${label}：${contextPopover.stats}`);
      }
    }
    for (const label of ["上下文已用", "系统提示词", "工具定义", "对话消息"]) {
      if (!contextPopover.summary.includes(label)) {
        throw new Error(`上下文摘要缺少 ${label}：${contextPopover.summary}`);
      }
    }
    if (contextPopover.summaryRows !== 3) {
      throw new Error(`上下文摘要图例行数异常：${contextPopover.summaryRows}`);
    }
    if (!contextPopover.summaryAfterSubagents) {
      throw new Error("上下文摘要未显示在会话面板下方");
    }
    if (contextPopover.nestedDialogs !== 0) {
      throw new Error(`上下文摘要引入了嵌套对话框：${contextPopover.nestedDialogs}`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "context-popover.png") });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".session-insights-popover"), null, {
      timeout: 5000,
    });

    log("子智能体入口与时间线");
    await page.goto(`${SERVER_BASE}/?popover=subagents`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".insights-subagent-row", { timeout: 30000 });
    if ((await page.locator(".subagent-entry").count()) !== 1) {
      throw new Error("子智能体顶栏入口缺失");
    }
    const subagentText = await page.locator(".insights-subagents").innerText();
    if (!subagentText.includes("独立验收 ZCode 修复") || !subagentText.includes("1分37秒")) {
      throw new Error(`子智能体列表异常：${subagentText}`);
    }
    await page.keyboard.press("Escape");
    await page.goto(`${SERVER_BASE}/?visual=timeline`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".timeline-column", { timeout: 30000 });
    await page.getByRole("button", { name: "Turn", exact: true }).click();
    await page.getByRole("button", { name: "Delta", exact: true }).click();
    await page.locator(".timeline-column").first().click();
    await page.waitForSelector(".timeline-detail", { timeout: 5000 });
    if (!(await page.locator(".timeline-detail").innerText()).includes("输入")) {
      throw new Error("时间线请求详情缺少输入 token");
    }

    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await waitForSessionReady(page);
    log("快捷键 Ctrl+B 折叠侧边栏");
    await page.keyboard.press("Control+b");
    await page.waitForFunction(
      () => document.querySelector(".app")?.classList.contains("sidebar-collapsed"),
      null,
      { timeout: 5000 },
    );
    await page.keyboard.press("Control+b");

    log("窄屏抽屉");
    await page.setViewportSize({ width: 768, height: 800 });
    await page.getByRole("button", { name: "展开侧边栏" }).click();
    await page.waitForFunction(
      () => document.querySelector(".app")?.classList.contains("mobile-sidebar-open"),
      null,
      { timeout: 5000 },
    );
    await page.locator(".mobile-sidebar-backdrop").click({ position: { x: 600, y: 400 } });
    await page.waitForFunction(
      () => !document.querySelector(".app")?.classList.contains("mobile-sidebar-open"),
      null,
      { timeout: 5000 },
    );
    await page.setViewportSize({ width: 1280, height: 800 });

    log("四档模式菜单与完全访问确认");
    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await waitForSessionReady(page);
    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10000 });
    await assertPopoverAnchored(page, ".mode-menu", ".mode-trigger", "模式菜单");
    const modeMenuText = await page.locator(".mode-menu").innerText();
    for (const label of ["计划模式", "变更前确认", "自主模式", "完全访问"]) {
      if (!modeMenuText.includes(label)) throw new Error(`模式菜单缺少：${label}`);
    }
    if (!modeMenuText.includes("在有风险时询问")) throw new Error("模式菜单缺少说明文案");
    await page.locator(".mode-menu-item", { hasText: "自主模式" }).click();
    await page.waitForFunction(
      () => document.querySelector(".mode-trigger-label")?.textContent === "自主模式",
      null,
      { timeout: 10000 },
    );
    if (await page.locator(".mode-menu").count()) throw new Error("选择模式后菜单未关闭");

    log("模式持久化：刷新后仍是自主模式");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await waitForSessionReady(page);
    await page.waitForFunction(
      () => document.querySelector(".mode-trigger-label")?.textContent === "自主模式",
      null,
      { timeout: 15000 },
    );

    log("完全访问必须二次确认，取消不改变模式");
    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10000 });
    await page.locator(".mode-menu-item", { hasText: "完全访问" }).click();
    await page.waitForSelector(".dialog-confirm", { timeout: 10000 });
    await assertDialogLayout(page, ".dialog-confirm", "完全访问确认");
    const fullAccessTitle = await page.locator(".dialog-confirm .dialog-head h2").innerText();
    if (!fullAccessTitle.includes("完全访问")) {
      throw new Error(`完全访问确认标题异常：${fullAccessTitle}`);
    }
    await page.getByRole("button", { name: "取消", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector(".dialog-confirm"), null, {
      timeout: 5000,
    });
    if ((await page.locator(".mode-trigger-label").innerText()) !== "自主模式") {
      throw new Error("取消完全访问后模式被改动");
    }

    log("确认后进入完全访问");
    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10000 });
    await page.locator(".mode-menu-item", { hasText: "完全访问" }).click();
    await page.waitForSelector(".dialog-confirm", { timeout: 10000 });
    const confirmButton = page.getByRole("button", { name: "确认启用", exact: true });
    if (!(await confirmButton.isDisabled())) throw new Error("未勾选风险确认时按钮应禁用");
    await page.locator(".dialog-ack input").check();
    await confirmButton.click();
    await page.waitForFunction(
      () => document.querySelector(".mode-trigger-label")?.textContent === "完全访问",
      null,
      { timeout: 10000 },
    );

    // V4 的 planEnabled 与权限模式独立：选择“计划模式”会开启计划闸门，但当前
    // yolo 权限模式保持不变。这正是用户日志中 mode=yolo 仍触发 ExitPlanMode 的状态。
    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10000 });
    await page.locator(".mode-menu-item", { hasText: "计划模式" }).click();
    await page.waitForFunction(() => !document.querySelector(".mode-menu"), null, {
      timeout: 10000,
    });
    if ((await page.locator(".mode-trigger-label").innerText()) !== "完全访问") {
      throw new Error("开启计划闸门后完全访问模式被意外改变");
    }

    log("完全访问下真实 ExitPlanMode 仍必须提供可点击的计划审批入口");
    await page.locator(".composer textarea").fill("__DCODE_PLAN_APPROVAL__");
    await page.locator("button.send-button").click();
    await page.waitForSelector('.interaction-panel[data-interaction-kind="userInput"]', {
      timeout: 15000,
    });
    if ((await page.locator(".mode-trigger-label").innerText()) !== "完全访问") {
      throw new Error("计划审批触发前权限模式不是完全访问");
    }
    const planPanelText = await page.locator(".interaction-panel").innerText();
    if (!planPanelText.includes("计划审批") || !planPanelText.includes("批准并退出计划模式")) {
      throw new Error(`计划审批入口缺失：${planPanelText}`);
    }
    await assertInteractionPanelLayout(page, "桌面完全访问计划审批");
    await page.screenshot({ path: join(ARTIFACT_DIR, "plan-approval.png") });

    await page.setViewportSize({ width: 390, height: 844 });
    await assertInteractionPanelLayout(page, "390px 完全访问计划审批");
    await page.screenshot({ path: join(ARTIFACT_DIR, "plan-approval-390.png") });
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.getByTestId("user-input-option-approve").click();
    await page.waitForFunction(() => !document.querySelector(".interaction-panel"), null, {
      timeout: 10000,
    });
    await page.waitForFunction(
      () => document.body.innerText.includes("Plan approval continued."),
      null,
      { timeout: 30000 },
    );
    log("计划审批批准后任务继续，面板正常收场");

    log("新会话继承工作区最近模式");
    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10000 });
    await page.locator(".mode-menu-item", { hasText: "自主模式" }).click();
    await page.waitForFunction(
      () => document.querySelector(".mode-trigger-label")?.textContent === "自主模式",
      null,
      { timeout: 10000 },
    );
    await page.keyboard.press("Control+n");
    await page.waitForFunction(
      () => document.querySelector(".mode-trigger-label")?.textContent === "自主模式",
      null,
      { timeout: 15000 },
    );
    const errorBanners = await page.locator(".error-banner").allInnerTexts();
    if (errorBanners.some((text) => text.includes("新会话未能恢复"))) {
      throw new Error(`新会话模式恢复出现错误：${errorBanners.join(" | ")}`);
    }
    await page.locator(".mode-trigger").click();
    await page.waitForSelector(".mode-menu", { timeout: 10000 });
    await page.locator(".mode-menu-item", { hasText: "变更前确认" }).click();
    await page.waitForFunction(
      () => document.querySelector(".mode-trigger-label")?.textContent === "变更前确认",
      null,
      { timeout: 10000 },
    );
    await page.screenshot({ path: join(ARTIFACT_DIR, "mode-menu.png") });

    log("计划面板默认收起并可展开");
    await page.goto(`${SERVER_BASE}/?panels=1`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".plan-panel", { timeout: 30000 });
    const collapsed = await page.evaluate(() => {
      const panel = document.querySelector(".plan-panel");
      if (!panel) throw new Error("缺少计划面板");
      return {
        height: Math.round(panel.getBoundingClientRect().height),
        text: panel.innerText,
        hasList: Boolean(panel.querySelector(".plan-list")),
        expanded: panel.querySelector(".plan-head")?.getAttribute("aria-expanded"),
      };
    });
    if (collapsed.height > 60) throw new Error(`计划收起高度过大：${collapsed.height}`);
    if (collapsed.hasList) throw new Error("计划默认收起时仍渲染完整列表");
    if (collapsed.expanded !== "false") throw new Error("计划 aria-expanded 未反映收起状态");
    if (!collapsed.text.includes("2/4") || !collapsed.text.includes("验证长会话性能")) {
      throw new Error(`计划收起摘要异常：${collapsed.text}`);
    }
    await page.locator(".plan-head").click();
    await page.waitForSelector(".plan-panel .plan-meter", { timeout: 5000 });
    const expanded = await page.evaluate(() => {
      const panel = document.querySelector(".plan-panel");
      return {
        height: Math.round(panel.getBoundingClientRect().height),
        items: panel.querySelectorAll(".plan-item").length,
      };
    });
    if (expanded.height <= collapsed.height) throw new Error("展开后计划面板没有变高");
    if (expanded.items !== 4) throw new Error(`展开后计划条目数异常：${expanded.items}`);
    await page.screenshot({ path: join(ARTIFACT_DIR, "plan-expanded.png") });

    log("DSH 风格状态栏读数、运行态与明细");
    await page.goto(`${SERVER_BASE}/?visual=statusbar`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".statusbar .stat-pill", { timeout: 30000 });
    const statusReadings = ["7 轮 159 步", "117 tok/s", "68.2M tok", "缓存命中 99%", "68.7 tok/s", "1,248 token", "71%"];
    await page.waitForFunction(
      (readings) => {
        const text = document.querySelector(".statusbar")?.innerText ?? "";
        return readings.every((reading) => text.includes(reading));
      },
      statusReadings,
      { timeout: 15000 },
    );
    const statusbar = await page.locator(".statusbar").innerText();
    for (const reading of statusReadings) {
      if (!statusbar.includes(reading)) {
        throw new Error(`状态栏缺少读数：${reading}（实际：${statusbar.replace(/\n/g, " | ")}）`);
      }
    }
    await page.locator(".stat-pill.activity").click();
    await page.waitForSelector(".stat-popover", { timeout: 5000 });
    const statDetails = await page.locator(".stat-popover").innerText();
    for (const label of ["模型", "推理档位", "工具调用", "模型用时", "工具调用用时", "统计范围"]) {
      if (!statDetails.includes(label)) throw new Error(`会话明细缺少：${label}`);
    }
    await page.locator(".stat-pill.usage").click();
    await page.waitForFunction(() => document.querySelectorAll(".stat-popover").length === 1, null, {
      timeout: 5000,
    });
    const popoverPortal = await page.evaluate(() => document.querySelector(".stat-popover")?.parentElement?.tagName);
    if (popoverPortal !== "BODY") throw new Error(`状态栏浮层未通过 portal 渲染：${popoverPortal}`);
    const usageDetails = await page.locator(".stat-popover").innerText();
    for (const label of ["缓存命中", "未缓存输入", "缓存读", "缓存写", "输出", "总计"]) {
      if (!usageDetails.includes(label)) throw new Error(`用量明细缺少：${label}`);
    }
    await page.locator(".stat-pill.live").click();
    await page.waitForFunction(() => document.querySelectorAll(".stat-popover").length === 1, null, {
      timeout: 5000,
    });
    const liveDetails = await page.locator(".stat-popover").innerText();
    for (const label of ["上次请求 TPS（精确）", "上次请求输出", "上次请求 TTFT", "请求模型", "统计口径"]) {
      if (!liveDetails.includes(label)) throw new Error(`实时 Token 明细缺少：${label}`);
    }
    await assertLiveDetailLayout(page, "桌面");
    await page.screenshot({ path: join(ARTIFACT_DIR, "statusbar-live-details.png") });
    await page.keyboard.press("Escape");
    await page.screenshot({ path: join(ARTIFACT_DIR, "statusbar-stats.png") });

    await page.goto(`${SERVER_BASE}/?visual=statusbar-running`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".statusbar .stat-pill.runtime", { timeout: 30000 });
    const runtimeText = await page.locator(".statusbar").innerText();
    if (
      !runtimeText.includes("Read · 24.0s") ||
      !runtimeText.includes("子 Agent 2 运行 / 3 结束") ||
      !runtimeText.includes("~53 tok/s") ||
      !runtimeText.includes("~2,123 token")
    ) {
      throw new Error(`运行态状态栏缺少数值：${runtimeText.replace(/\n/g, " | ")}`);
    }
    await page.locator(".stat-pill.runtime").click();
    await page.waitForSelector(".stat-popover", { timeout: 5000 });
    const runtimeDetails = await page.locator(".stat-popover").innerText();
    for (const label of ["当前工具", "活跃用时", "运行目标", "子 Agent"]) {
      if (!runtimeDetails.includes(label)) throw new Error(`运行态明细缺少：${label}`);
    }
    await page.keyboard.press("Escape");
    await page.locator(".stat-pill.subagents").click();
    await page.waitForSelector(".stat-popover", { timeout: 5000 });
    const subagentDetails = await page.locator(".stat-popover").innerText();
    if (!subagentDetails.includes("运行中") || !subagentDetails.includes("已结束")) {
      throw new Error(`子 Agent 明细缺失：${subagentDetails}`);
    }
    await page.keyboard.press("Escape");
    await page.screenshot({ path: join(ARTIFACT_DIR, "statusbar-runtime.png") });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${SERVER_BASE}/?visual=statusbar-running`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".statusbar .stat-pill.runtime", { timeout: 30000 });
    const narrow = await page.evaluate(() => {
      const runtime = document.querySelector(".stat-pill.runtime");
      const reading = document.querySelector(".runtime-reading");
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        runtimeVisible: Boolean(runtime && runtime.getBoundingClientRect().width > 0),
        runtimeWidth: Math.round(runtime?.getBoundingClientRect().width ?? 0),
        subagentWidth: Math.round(document.querySelector(".stat-pill.subagents")?.getBoundingClientRect().width ?? 0),
        readingHidden: reading ? getComputedStyle(reading).display === "none" : false,
        liveRateVisible: Boolean(
          document.querySelector(".stat-pill.live .live-rate")?.getBoundingClientRect().width,
        ),
        liveOutputHidden: getComputedStyle(
          document.querySelector(".stat-pill.live .live-output-group") ?? document.body,
        ).display === "none",
        runtimeLabel: runtime?.getAttribute("aria-label") ?? "",
      };
    });
    if (narrow.overflow) throw new Error("390px 状态栏横向溢出");
    if (!narrow.runtimeVisible || !narrow.readingHidden || !narrow.runtimeLabel.includes("Read")) {
      throw new Error(`390px 运行态降级异常：${JSON.stringify(narrow)}`);
    }
    if (narrow.runtimeWidth < 24 || narrow.subagentWidth < 24) {
      throw new Error(`390px 图标按钮点击目标过小：${JSON.stringify(narrow)}`);
    }
    if (!narrow.liveRateVisible || !narrow.liveOutputHidden) {
      throw new Error(`390px 实时速率降级异常：${JSON.stringify(narrow)}`);
    }
    await page.locator(".stat-pill.live").click();
    await page.waitForSelector(".stat-popover-live", { timeout: 5000 });
    await assertLiveDetailLayout(page, "390px");
    await page.screenshot({ path: join(ARTIFACT_DIR, "statusbar-live-details-390.png") });
    await page.keyboard.press("Escape");
// END LEGACY panels-statusbar
}
