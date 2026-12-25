export async function runRedesign(ctx) {
  const {
    page,
    log,
    join,
    SERVER_BASE,
    ARTIFACT_DIR,
    waitForSessionReady,
  } = ctx;

// BEGIN LEGACY redesign
    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await waitForSessionReady(page);
    const connectedState = await page.evaluate(() => ({
      topbar: document.querySelector(".subtitle")?.textContent ?? "",
      state: document.querySelector(".conn-state")?.textContent ?? "",
      sidebarNotice: document.querySelector(".workspace-connecting")?.textContent ?? "",
    }));
    if (connectedState.topbar.includes("连接中") || connectedState.topbar.includes("正在连接")) {
      throw new Error(`连接成功后顶栏仍有检查文案：${connectedState.topbar}`);
    }
    if (!connectedState.state.includes("已连接")) {
      throw new Error(`连接状态缺少可读文本：${JSON.stringify(connectedState)}`);
    }
    if (connectedState.sidebarNotice.includes("正在连接")) {
      throw new Error("连接成功后侧栏仍有连接提示");
    }

    log("A01/A02/A05/A07/A09/A10：改版首页、模式隔离与命令中心");
    await page.setViewportSize({ width: 1600, height: 1000 });
    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
    await page.waitForSelector(".home-view", { timeout: 10000 });
    const homeGeometry = await page.evaluate(() => {
      const rail = document.querySelector(".mode-rail")?.getBoundingClientRect();
      const sidebar = document.querySelector(".sidebar")?.getBoundingClientRect();
      const main = document.querySelector(".main")?.getBoundingClientRect();
      const home = document.querySelector(".home-content")?.getBoundingClientRect();
      const topbar = document.querySelector(".topbar")?.getBoundingClientRect();
      const statusbar = document.querySelector(".statusbar")?.getBoundingClientRect();
      if (!rail || !sidebar || !main || !home || !topbar || !statusbar) throw new Error("首页外壳元素缺失");
      return {
        railWidth: rail.width,
        sidebarWidth: sidebar.width,
        mainLeft: main.left,
        homeWidth: home.width,
        homeCenter: home.left + home.width / 2,
        topbarHeight: topbar.height,
        statusbarHeight: statusbar.height,
        topTabs: document.querySelectorAll(".topbar .view-tabs").length,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    });
    if (homeGeometry.railWidth !== 60 || homeGeometry.sidebarWidth !== 240 || homeGeometry.mainLeft !== 300) {
      throw new Error(`A01 三栏几何异常：${JSON.stringify(homeGeometry)}`);
    }
    if (Math.abs(homeGeometry.homeWidth - 780) > 1 || Math.abs(homeGeometry.homeCenter - 950) > 1) {
      throw new Error(`A01 首页内容几何异常：${JSON.stringify(homeGeometry)}`);
    }
    if (homeGeometry.topbarHeight !== 42 || homeGeometry.statusbarHeight !== 24 || homeGeometry.topTabs !== 0 || homeGeometry.overflow) {
      throw new Error(`A01 标题栏/状态栏异常：${JSON.stringify(homeGeometry)}`);
    }
    await page.waitForTimeout(350);
    const homeLayout = await page.evaluate(() => {
      const rect = (selector) => {
        const element = document.querySelector(selector);
        if (!element) throw new Error(`首页元素缺失：${selector}`);
        return element.getBoundingClientRect();
      };
      const surface = (selector) => {
        const style = getComputedStyle(document.querySelector(selector));
        return { borderColor: style.borderColor, boxShadow: style.boxShadow, backgroundColor: style.backgroundColor };
      };
      return {
        home: rect(".home-content").toJSON(),
        title: rect(".home-title").toJSON(),
        composer: rect(".composer-home").toJSON(),
        context: rect(".home-context-row").toJSON(),
        quick: rect(".home-quick-start").toJSON(),
        quickTitle: rect(".home-quick-start h2").toJSON(),
        quickCards: rect(".home-quick-grid").toJSON(),
        searchSurface: surface(".session-search-wrap"),
        activeModes: document.querySelectorAll(".mode-rail-item.active").length,
        activeWorkspaces: document.querySelectorAll(".workspace-row.active").length,
      };
    });
    for (const [label, left] of [["composer", homeLayout.composer.left], ["context", homeLayout.context.left], ["quick", homeLayout.quick.left]]) {
      if (Math.abs(left - homeLayout.home.left) > 1 || Math.abs(homeLayout[label].width - homeLayout.home.width) > 1) {
        throw new Error(`A01 首页 ${label} 未与 780px 内容列对齐：${JSON.stringify(homeLayout)}`);
      }
    }
    const homeSpacing = {
      composerHeight: homeLayout.composer.height,
      titleToComposer: homeLayout.composer.top - homeLayout.title.bottom,
      composerToContext: homeLayout.context.top - homeLayout.composer.bottom,
      contextToQuick: homeLayout.quick.top - homeLayout.context.bottom,
      titleToCards: homeLayout.quickCards.top - homeLayout.quickTitle.bottom,
    };
    if (Math.abs(homeSpacing.composerHeight - 120) > 1 ||
        Math.abs(homeSpacing.titleToComposer - 24) > 1 ||
        Math.abs(homeSpacing.composerToContext - 8) > 1 ||
        Math.abs(homeSpacing.contextToQuick - 24) > 1 ||
        Math.abs(homeSpacing.titleToCards - 8) > 1) {
      throw new Error(`A01 首页紧凑密度间距异常：${JSON.stringify(homeSpacing)}`);
    }
    if (homeLayout.activeModes !== 1 || homeLayout.activeWorkspaces !== 1) {
      throw new Error(`A01 设计稿中的当前模式/工作区弱选中丢失：${JSON.stringify(homeLayout)}`);
    }
    await page.locator(".composer textarea").focus();
    await page.waitForTimeout(300);
    const focusedComposerSurface = await page.locator(".composer-home").evaluate((element) => {
      const style = getComputedStyle(element);
      return { borderColor: style.borderColor, boxShadow: style.boxShadow, backgroundColor: style.backgroundColor };
    });
    await page.evaluate(() => {
      (document.activeElement instanceof HTMLElement ? document.activeElement : undefined)?.blur();
    });
    await page.waitForTimeout(220);
    const blurredComposerSurface = await page.locator(".composer-home").evaluate((element) => {
      const style = getComputedStyle(element);
      return { borderColor: style.borderColor, boxShadow: style.boxShadow, backgroundColor: style.backgroundColor };
    });
    if (JSON.stringify(blurredComposerSurface) === JSON.stringify(focusedComposerSurface)) {
      throw new Error(`A01 首页输入框聚焦状态缺少品牌焦点反馈：${JSON.stringify({ focused: focusedComposerSurface, blurred: blurredComposerSurface })}`);
    }
    await page.locator(".session-search").focus();
    const focusedSearchSurface = await page.locator(".session-search-wrap").evaluate((element) => {
      const style = getComputedStyle(element);
      return { borderColor: style.borderColor, boxShadow: style.boxShadow, backgroundColor: style.backgroundColor };
    });
    if (JSON.stringify(focusedSearchSurface) === JSON.stringify(homeLayout.searchSurface)) {
      throw new Error(`A01 侧栏搜索聚焦状态缺少可见反馈：${JSON.stringify({ resting: homeLayout.searchSurface, focused: focusedSearchSurface })}`);
    }
    await page.locator(".composer textarea").focus();
    await page.screenshot({ path: join(ARTIFACT_DIR, "redesign-home-1600.png") });

    await page.locator(".composer textarea").fill("code draft");
    await page.locator('.mode-rail-item[aria-label="对话模式"]').click();
    await page.locator(".chat-composer textarea").fill("chat draft");
    await page.locator('.mode-rail-item[aria-label="工作模式"]').click();
    await page.locator(".mode-draft-input").fill("work draft");
    if (!(await page.getByRole("button", { name: "发送（未接入）" }).isDisabled())) {
      throw new Error("A10 工作模式发送入口未禁用");
    }
    await page.locator('.mode-rail-item[aria-label="Code模式"]').click();
    if ((await page.locator(".composer textarea").inputValue()) !== "code draft") {
      throw new Error("A02 Code 草稿未恢复");
    }
    await page.locator('.mode-rail-item[aria-label="对话模式"]').click();
    if ((await page.locator(".chat-composer textarea").inputValue()) !== "chat draft") {
      throw new Error("A02 对话草稿未恢复");
    }
    if (await page.locator(".composer").count()) throw new Error("A10 对话模式错误渲染了 Code 输入区");
    await page.locator('.mode-rail-footer-button[aria-label="设置"]').click();
    await page.waitForSelector(".settings-view", { timeout: 5000 });
    await page.getByRole("button", { name: "返回", exact: true }).click();
    if ((await page.locator(".chat-composer textarea").inputValue()) !== "chat draft") {
      throw new Error("A02 对话设置返回后草稿丢失");
    }
    await page.locator('.mode-rail-item[aria-label="Code模式"]').click();
    await page.locator(".new-session").click();
    await page.waitForSelector(".home-view", { timeout: 10000 });
    await page.locator('.mode-rail-item[aria-label="对话模式"]').click();
    if ((await page.locator(".chat-composer textarea").inputValue()) !== "chat draft") {
      throw new Error("A02 Code 新建会话后对话草稿丢失");
    }
    await page.locator('.mode-rail-item[aria-label="Code模式"]').click();
    await page.locator(".composer textarea").fill("code draft");

    await page.getByRole("button", { name: "理解项目", exact: true }).click();
    await page.getByRole("button", { name: "追加到末尾", exact: true }).click();
    const appendedDraft = await page.locator(".composer textarea").inputValue();
    if (!appendedDraft.startsWith("code draft") || !appendedDraft.includes("请梳理当前项目")) {
      throw new Error(`A05 快速开始未追加到草稿：${appendedDraft}`);
    }
    await page.locator(".composer textarea").fill("");
    await page.getByRole("button", { name: "审查改动", exact: true }).click();
    if (!(await page.locator(".composer textarea").inputValue()).includes("未提交的改动")) {
      throw new Error("A05 快速开始未只填入草稿");
    }
    await page.getByRole("button", { name: "引用工作区文件" }).click();
    await page.waitForSelector(".composer-mention-menu", { timeout: 10000 });
    await page.locator(".composer-mention-menu .composer-command-item", { hasText: "README.md" }).first().click();
    if (!(await page.locator(".composer textarea").inputValue()).includes("@README.md")) {
      throw new Error("A05 @ 文件引用未插入草稿");
    }
    await page.locator(".composer textarea").fill("查看 @missing-file.ts");
    await page.locator("button.send-button").click();
    await page.waitForSelector(".error-banner", { timeout: 10000 });
    await page.waitForFunction(() => {
      const error = document.querySelector(".error-banner")?.textContent ?? "";
      const input = document.querySelector(".composer textarea");
      return error.includes("引用文件不存在") && input instanceof HTMLTextAreaElement && input.value === "查看 @missing-file.ts";
    }, undefined, { timeout: 20000 });
    await page.locator(".composer textarea").fill("");
    await page.locator(".composer textarea").click({ button: "right" });
    await page.waitForSelector(".context-menu", { timeout: 5000 });
    for (const label of ["撤销", "重做", "剪切", "复制", "粘贴", "全选"]) {
      if (!(await page.locator(".context-menu").innerText()).includes(label)) {
        throw new Error(`A07 输入框右键菜单缺少：${label}`);
      }
    }
    await page.keyboard.press("Escape");

    await page.locator('.mode-rail-footer-button[aria-label="设置"]').click();
    await page.locator(".settings-nav-item", { hasText: "全部命令" }).click();
    const commandIds = await page.locator(".settings-command-item").evaluateAll((items) => items.map((item) => item.getAttribute("data-command-id")));
    for (const id of ["open-logs", "reload", "quit", "edit-undo", "edit-redo", "edit-cut", "edit-copy", "edit-paste", "edit-select-all", "zoom-in", "zoom-out", "zoom-reset", "toggle-devtools", "about"]) {
      if (!commandIds.includes(id)) throw new Error(`A07 原菜单命令缺失：${id}`);
    }
    if (!(await page.locator('[data-command-id="toggle-terminal"] button').isDisabled())) {
      throw new Error("A07 未接入终端未显示禁用原因");
    }
    await page.getByRole("button", { name: "返回", exact: true }).click();
    for (const width of [1280, 1024, 768]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
      const responsive = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        modes: [...document.querySelectorAll(".mode-rail-item")].every((item) => item.getBoundingClientRect().width > 0),
        composer: document.querySelector(".composer")?.getBoundingClientRect().toJSON(),
      }));
      if (responsive.overflow || !responsive.modes || !responsive.composer || responsive.composer.left < 0 || responsive.composer.right > width + 1) {
        throw new Error(`A09 ${width}px 布局异常：${JSON.stringify(responsive)}`);
      }
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
// END LEGACY redesign
}
