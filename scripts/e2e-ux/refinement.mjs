import { writeFile } from "node:fs/promises";

const VIEWPORTS = [
  { width: 2560, height: 1440 },
  { width: 1920, height: 1080 },
  { width: 1600, height: 1000 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1280, height: 800 },
];

const DPRS = [1, 1.25, 1.5];

async function computed(page, selector, pseudo) {
  return page.locator(selector).first().evaluate((element, pseudoElement) => {
    const style = getComputedStyle(element, pseudoElement);
    return {
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      lineHeight: style.lineHeight,
      color: style.color,
      backgroundColor: style.backgroundColor,
      borderColor: style.borderColor,
      borderRadius: style.borderRadius,
      boxShadow: style.boxShadow,
      opacity: style.opacity,
      width: style.width,
      height: style.height,
      padding: style.padding,
      fontFamily: style.fontFamily,
    };
  }, pseudo);
}

async function rect(page, selector) {
  return page.locator(selector).first().evaluate((element) => element.getBoundingClientRect().toJSON());
}

function assertNear(actual, expected, label, tolerance = 1) {
  if (Math.abs(actual - expected) > tolerance) {
    throw new Error(`${label} 期望 ${expected}，实际 ${actual}`);
  }
}

export async function runRefinement(ctx) {
  const { page, browser, log, join, SERVER_BASE, ARTIFACT_DIR, waitForSessionReady } = ctx;

// BEGIN LEGACY refinement
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
  await page.waitForSelector(".home-view", { timeout: 10000 });
  await waitForSessionReady(page);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);

  const shell = await page.evaluate(() => {
    const readRect = (selector) => document.querySelector(selector)?.getBoundingClientRect().toJSON();
    const rootStyle = getComputedStyle(document.documentElement);
    return {
      rootFontSize: rootStyle.fontSize,
      rootZoom: rootStyle.zoom,
      rootTransform: rootStyle.transform,
      appZoom: getComputedStyle(document.querySelector(".app")).zoom,
      appTransform: getComputedStyle(document.querySelector(".app")).transform,
      visualViewportScale: window.visualViewport?.scale,
      bodyFontFamily: getComputedStyle(document.body).fontFamily,
      canvas: rootStyle.getPropertyValue("--bg-primary").trim(),
      navigation: rootStyle.getPropertyValue("--bg-navigation").trim(),
      sidebar: rootStyle.getPropertyValue("--bg-sidebar").trim(),
      surface: rootStyle.getPropertyValue("--bg-surface").trim(),
      input: rootStyle.getPropertyValue("--bg-input").trim(),
      accent: rootStyle.getPropertyValue("--accent-primary").trim(),
      mainBackground: getComputedStyle(document.querySelector(".main")).backgroundColor,
      sidebarBackground: getComputedStyle(document.querySelector(".sidebar")).backgroundColor,
      railBackground: getComputedStyle(document.querySelector(".mode-rail")).backgroundColor,
      primaryText: getComputedStyle(document.querySelector(".home-title")).color,
      rail: readRect(".mode-rail"),
      sidebarRect: readRect(".sidebar"),
      brand: readRect(".brand"),
      newSession: readRect(".new-session"),
      search: readRect(".sidebar-search"),
      workspace: readRect(".workspace-row"),
      modeIcon: readRect(".mode-rail-item svg"),
      avatar: document.querySelector(".mode-rail-avatar")?.getAttribute("data-user-avatar"),
      avatarText: document.querySelector(".mode-rail-avatar")?.textContent?.trim(),
      subtitleCount: document.querySelectorAll(".topbar .subtitle").length,
      terminalDisabled: document.querySelector('.topbar button[aria-label="终端"]')?.disabled,
      activeModes: document.querySelectorAll(".mode-rail-item.active").length,
      activeWorkspaces: document.querySelectorAll(".workspace-row.active").length,
      emptySessionRows: [...document.querySelectorAll(".workspace-sessions .session-title")].filter(
        (element) => element.textContent?.trim() === "新会话",
      ).length,
    };
  });

  if (shell.rootFontSize !== "13px" || !shell.bodyFontFamily.includes("Inter")) {
    throw new Error(`字体根节点或字体栈异常：${JSON.stringify(shell)}`);
  }
  if (shell.canvas !== "#0d0e11" || shell.navigation !== "#101115" || shell.sidebar !== "#121318" ||
      shell.surface !== "#191b22" || shell.input !== "#191b22" || shell.accent !== "#a78bfa") {
    throw new Error(`深色品牌 token 异常：${JSON.stringify(shell)}`);
  }
  if (shell.mainBackground !== "rgb(13, 14, 17)" || shell.sidebarBackground !== "rgb(18, 19, 24)" ||
      shell.railBackground !== "rgb(16, 17, 21)" || shell.primaryText !== "rgb(228, 228, 231)") {
    throw new Error(`深色主题 computedStyle 别名异常：${JSON.stringify(shell)}`);
  }
  if (!["auto", "1"].includes(shell.rootZoom) || shell.rootTransform !== "none" || !["auto", "1"].includes(shell.appZoom) ||
      shell.appTransform !== "none" || shell.visualViewportScale !== 1) {
    throw new Error(`检测到重复页面缩放：${JSON.stringify(shell)}`);
  }
  assertNear(shell.rail.width, 60, "模式栏宽度");
  assertNear(shell.sidebarRect.width, 240, "侧栏默认宽度");
  assertNear(shell.brand.height, 44, "品牌区高度");
  assertNear(shell.newSession.height, 32, "新建会话高度");
  assertNear(shell.search.height, 32, "搜索控件高度");
  assertNear(shell.workspace.height, 32, "工作区行高");
  assertNear(shell.modeIcon.width, 19, "模式图标尺寸");
  if (!["initial", "fallback"].includes(shell.avatar) || shell.avatarText === "本") {
    throw new Error(`头像未使用真实身份或中性回退：${JSON.stringify(shell)}`);
  }
  if (shell.subtitleCount !== 0 || shell.terminalDisabled !== true || shell.activeModes !== 1 || shell.activeWorkspaces !== 1) {
    throw new Error(`标题栏或导航状态异常：${JSON.stringify(shell)}`);
  }
  if (shell.emptySessionRows !== 0) {
    throw new Error(`空白首页仍生成“新会话”历史：${JSON.stringify(shell)}`);
  }

  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await page.waitForTimeout(220);

  const typography = {
    title: await computed(page, ".home-title"),
    titleRect: await rect(page, ".home-title"),
    logo: await rect(page, ".home-brand-mark"),
    homeContentRect: await rect(page, ".home-content"),
    composer: await computed(page, ".composer-home"),
    composerRect: await rect(page, ".composer-home"),
    actionsRect: await rect(page, ".composer-actions"),
    textarea: await computed(page, ".composer textarea"),
    placeholder: await computed(page, ".composer textarea", "::placeholder"),
    actions: await computed(page, ".composer-actions"),
    send: await computed(page, ".send-button"),
    sendRect: await rect(page, ".send-button"),
    context: await computed(page, ".home-context-row"),
    contextRect: await rect(page, ".home-context-row"),
    quickTitle: await computed(page, ".home-quick-start h2"),
    quickStartRect: await rect(page, ".home-quick-start"),
    quickGridRect: await rect(page, ".home-quick-grid"),
    quickCard: await computed(page, ".home-quick-item"),
    quickCardRect: await rect(page, ".home-quick-item"),
    quickCardRects: await page.locator(".home-quick-item").evaluateAll((elements) =>
      elements.map((element) => element.getBoundingClientRect().toJSON()),
    ),
    statusbar: await computed(page, ".statusbar"),
    statusDot: await computed(page, ".statusbar .conn-dot"),
    topbar: await computed(page, ".topbar"),
    model: await computed(page, ".model-trigger"),
    mode: await computed(page, ".mode-trigger"),
  };

  if (typography.title.fontSize !== "24px" || typography.title.fontWeight !== "500" || typography.title.lineHeight !== "32px") {
    throw new Error(`首页标题字号异常：${JSON.stringify(typography.title)}`);
  }
  assertNear(typography.logo.width, 40, "首页 Logo 宽度");
  assertNear(typography.logo.height, 40, "首页 Logo 高度");
  assertNear(typography.composerRect.height, 120, "首页 Composer 高度");
  if (typography.composer.borderRadius !== "13px" || typography.composer.backgroundColor !== "rgb(25, 27, 34)" ||
      typography.composer.borderColor !== "rgba(255, 255, 255, 0.06)" || typography.composer.boxShadow !== "none") {
    throw new Error(`首页 Composer 表面异常：${JSON.stringify(typography.composer)}`);
  }
  assertNear(
    typography.composerRect.bottom - typography.actionsRect.bottom,
    13,
    "首页 Composer 工具栏下缘留白",
  );
  if (typography.textarea.fontSize !== "14px" || typography.placeholder.fontSize !== "14px" || typography.textarea.lineHeight !== "22px") {
    throw new Error(`输入框正文/占位字号异常：${JSON.stringify(typography)}`);
  }
  assertNear(Number.parseFloat(typography.actions.height), 28, "工具栏高度");
  assertNear(typography.sendRect.width, 32, "发送按钮宽度");
  assertNear(typography.sendRect.height, 32, "发送按钮高度");
  if (typography.send.borderRadius !== "8px" || typography.send.backgroundColor === "rgba(0, 0, 0, 0)") {
    throw new Error(`发送按钮禁用态不可见：${JSON.stringify(typography.send)}`);
  }
  if (typography.context.fontSize !== "12px" || typography.quickTitle.fontSize !== "12px" ||
      typography.quickCard.fontSize !== "12px" || typography.model.fontSize !== "12px" || typography.mode.fontSize !== "12px") {
    throw new Error(`上下文/快速开始/选择器字号异常：${JSON.stringify(typography)}`);
  }
  assertNear(typography.quickCardRect.height, 32, "快速开始卡片高度");
  const quickGrid = typography.quickGridRect;
  const quickCards = typography.quickCardRects;
  if (quickCards.length !== 3) {
    throw new Error(`快速开始按钮数量异常：${JSON.stringify(quickCards)}`);
  }
  for (const [index, card] of quickCards.entries()) {
    assertNear(card.top, quickCards[0].top, `快速开始第 ${index + 1} 个按钮顶边`);
    assertNear(card.width, quickCards[0].width, `快速开始第 ${index + 1} 个按钮宽度`);
    assertNear(card.height, 32, `快速开始第 ${index + 1} 个按钮高度`);
  }
  assertNear(quickCards[0].left, quickGrid.left, "快速开始按钮行左边缘");
  assertNear(quickCards[2].right, quickGrid.right, "快速开始按钮行右边缘");
  assertNear(quickCards[1].left - quickCards[0].right, 8, "快速开始第一间距");
  assertNear(quickCards[2].left - quickCards[1].right, 8, "快速开始第二间距");
  assertNear(
    quickCards.reduce((total, card) => total + card.width, 0) + 16,
    quickGrid.width,
    "快速开始按钮整行宽度",
  );
  assertNear(typography.composerRect.top - typography.titleRect.bottom, 24, "标题到 Composer 间距");
  assertNear(typography.contextRect.top - typography.composerRect.bottom, 8, "Composer 到上下文间距");
  assertNear(typography.quickStartRect.top - typography.contextRect.bottom, 24, "上下文到快速开始间距");
  if (typography.homeContentRect.width > 780.5 || typography.homeContentRect.height > 400) {
    throw new Error(`首页内容密度不足：${JSON.stringify(typography.homeContentRect)}`);
  }
  assertNear(Number.parseFloat(typography.statusbar.height), 24, "状态栏高度");
  assertNear(Number.parseFloat(typography.statusDot.width), 6, "连接状态点尺寸");
  assertNear(Number.parseFloat(typography.topbar.height), 42, "标题栏高度");

  const contextNodes = await page.locator("[data-context]").evaluateAll((elements) =>
    elements.map((element) => ({
      kind: element.getAttribute("data-context"),
      tag: element.tagName,
      chevrons: element.querySelectorAll('svg[class*="chevron"]').length,
    })),
  );
  if (contextNodes.some((node) => node.tag !== "SPAN" || node.chevrons !== 0)) {
    throw new Error(`项目/分支出现误导性切换入口：${JSON.stringify(contextNodes)}`);
  }

  const restingComposer = await computed(page, ".composer-home");
  await page.locator(".composer textarea").focus();
  await page.waitForTimeout(220);
  const focusedComposer = await computed(page, ".composer-home");
  if (focusedComposer.borderColor === restingComposer.borderColor || focusedComposer.boxShadow !== "none") {
    throw new Error(`Composer 聚焦反馈不可见：${JSON.stringify({ restingComposer, focusedComposer })}`);
  }
  await page.locator(".composer textarea").blur();
  await page.waitForTimeout(220);
  const blurredComposer = await computed(page, ".composer-home");
  if (blurredComposer.borderColor !== restingComposer.borderColor || blurredComposer.boxShadow !== restingComposer.boxShadow) {
    throw new Error(`Composer 失焦后未恢复：${JSON.stringify({ restingComposer, blurredComposer })}`);
  }

  const send = page.locator("button.send-button");
  if (!(await send.isDisabled())) throw new Error("空输入发送按钮未禁用");
  await page.locator(".composer textarea").fill("   ");
  if (!(await send.isDisabled())) throw new Error("纯空白输入发送按钮未禁用");
  await page.locator(".composer textarea").fill("hello");
  if (await send.isDisabled()) throw new Error("有效输入发送按钮未启用");
  await page.waitForTimeout(220);
  const enabledSend = await computed(page, ".send-button");
  if (enabledSend.backgroundColor !== "rgb(167, 139, 250)" || enabledSend.color !== "rgb(23, 19, 37)") {
    throw new Error(`发送按钮品牌色异常：${JSON.stringify(enabledSend)}`);
  }
  await page.locator(".composer textarea").fill("");

  const quick = page.locator(".home-quick-item").first();
  const quickBefore = await rect(page, ".home-quick-item");
  await quick.hover();
  await page.waitForTimeout(180);
  const quickHover = await page.locator(".home-quick-item").first().evaluate((element) => ({
    background: getComputedStyle(element).backgroundColor,
    icon: getComputedStyle(element.querySelector("svg")).color,
    arrowOpacity: getComputedStyle(element.querySelector(".home-quick-arrow")).opacity,
    rect: element.getBoundingClientRect().toJSON(),
  }));
  if (quickHover.icon !== "rgb(167, 139, 250)" || quickHover.arrowOpacity !== "1" ||
      Math.abs(quickHover.rect.width - quickBefore.width) > 1 || Math.abs(quickHover.rect.height - quickBefore.height) > 1) {
    throw new Error(`快速开始 Hover 状态异常：${JSON.stringify(quickHover)}`);
  }
  await page.mouse.down();
  await page.waitForTimeout(180);
  const quickActive = await computed(page, ".home-quick-item");
  await page.mouse.up();
  if (quickActive.backgroundColor === quickHover.background) {
    throw new Error(`快速开始 Active 状态无反馈：${JSON.stringify({ quickHover, quickActive })}`);
  }

  const terminal = page.locator('.topbar button[aria-label="终端"]');
  const terminalBefore = await terminal.evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundColor, color: style.color, opacity: style.opacity };
  });
  await terminal.hover();
  await page.waitForTimeout(180);
  const terminalAfter = await terminal.evaluate((element) => {
    const style = getComputedStyle(element);
    return { background: style.backgroundColor, color: style.color, opacity: style.opacity };
  });
  if (JSON.stringify(terminalBefore) !== JSON.stringify(terminalAfter)) {
    throw new Error(`禁用终端按钮 Hover 仍变色：${JSON.stringify({ terminalBefore, terminalAfter })}`);
  }

  const resizer = page.locator(".sidebar-resizer");
  const handle = await resizer.boundingBox();
  if (!handle) throw new Error("侧栏拖动分隔器不可见");
  await page.mouse.move(handle.x + 2, handle.y + 120);
  await page.mouse.down();
  await page.mouse.move(handle.x + 2 + 160, handle.y + 120, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  assertNear((await rect(page, ".sidebar")).width, 360, "拖动到最大宽度");
  assertNear((await rect(page, ".main")).left, 420, "最大宽度下主区域左边缘");
  await resizer.focus();
  await page.keyboard.press("Home");
  await page.waitForTimeout(220);
  assertNear((await rect(page, ".sidebar")).width, 200, "键盘 Home 最小宽度");
  await page.keyboard.press("End");
  await page.waitForTimeout(220);
  assertNear((await rect(page, ".sidebar")).width, 360, "键盘 End 最大宽度");
  await page.keyboard.press("ArrowLeft");
  await page.waitForTimeout(220);
  assertNear((await rect(page, ".sidebar")).width, 352, "键盘 ArrowLeft 步进");
  await resizer.dblclick();
  await page.waitForTimeout(220);
  assertNear((await rect(page, ".sidebar")).width, 240, "双击恢复默认宽度");

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
  await page.waitForSelector(".home-view", { timeout: 10000 });
  await waitForSessionReady(page);
  assertNear((await rect(page, ".sidebar")).width, 240, "刷新后侧栏宽度持久化");

  let createSessionFrames = 0;
  const watchCreateSession = (webSocket) => {
    webSocket.on("framesent", (frame) => {
      const payload = typeof frame.payload === "string" ? frame.payload : frame.payload.toString();
      if (payload.includes("createSession")) createSessionFrames += 1;
    });
  };
  page.on("websocket", watchCreateSession);
  for (let index = 0; index < 3; index += 1) {
    await page.locator(".new-session").click();
    await page.waitForTimeout(120);
  }
  if (!(await page.locator(".home-view").isVisible()) || createSessionFrames !== 0) {
    throw new Error(`空白会话重复新建：createSessionFrames=${createSessionFrames}`);
  }
  if (await page.locator(".workspace-sessions .session-title", { hasText: "新会话" }).count()) {
    throw new Error("空白会话点击 New 后仍产生历史占位");
  }
  page.off("websocket", watchCreateSession);

  const matrix = [];
  for (const dpr of DPRS) {
    for (const viewport of VIEWPORTS) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: dpr });
      const matrixPage = await context.newPage();
      await matrixPage.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
      await matrixPage.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
      await matrixPage.waitForSelector(".home-view", { timeout: 10000 });
      await waitForSessionReady(matrixPage);
      await matrixPage.evaluate(() => document.fonts.ready);
      await matrixPage.waitForTimeout(150);
      const metrics = await matrixPage.evaluate(() => {
        const selectors = [
          ".mode-rail",
          ".sidebar",
          ".topbar",
          ".home-content",
          ".composer-home",
          ".home-context-row",
          ".home-quick-grid",
          ".home-quick-item",
          ".statusbar",
        ];
        const boxes = selectors.map((selector) => {
          const element = document.querySelector(selector);
          if (!element) throw new Error(`矩阵缺少 ${selector}`);
          return { selector, ...element.getBoundingClientRect().toJSON() };
        });
        const visibleText = [...document.querySelectorAll(
          ".mode-rail-item,.new-session,.session-search,.workspace-label,.title-block h1,.composer textarea,.model-trigger,.mode-trigger,.home-context-row,.home-quick-item,.statusbar",
        )].filter((element) => {
          const style = getComputedStyle(element);
          return style.display !== "none" && style.visibility !== "hidden" && element.getBoundingClientRect().width > 0;
        });
        return {
          viewport: { width: innerWidth, height: innerHeight },
          dpr: devicePixelRatio,
          documentOverflow: document.documentElement.scrollWidth - innerWidth,
          bodyOverflow: document.body.scrollWidth - innerWidth,
          boxes,
          quickCards: [...document.querySelectorAll(".home-quick-item")].map(
            (element) => element.getBoundingClientRect().toJSON(),
          ),
          minVisibleFontSize: Math.min(...visibleText.map((element) => Number.parseFloat(getComputedStyle(element).fontSize))),
          undersizedText: visibleText
            .map((element) => ({ className: element.className, fontSize: Number.parseFloat(getComputedStyle(element).fontSize) }))
            .filter((entry) => entry.fontSize < 12),
          titleFontSize: getComputedStyle(document.querySelector(".home-title")).fontSize,
          composerHeight: document.querySelector(".composer-home").getBoundingClientRect().height,
          sendSize: document.querySelector(".send-button").getBoundingClientRect().toJSON(),
        };
      });
      if (metrics.documentOverflow > 1 || metrics.bodyOverflow > 1 || metrics.minVisibleFontSize < 11) {
        throw new Error(`${viewport.width}x${viewport.height}@${dpr}x 溢出或字号异常：${JSON.stringify(metrics)}`);
      }
      if (metrics.undersizedText.some((entry) => !/mode-rail-item|statusbar/.test(entry.className))) {
        throw new Error(`${viewport.width}x${viewport.height}@${dpr}x 正文或控件字号低于 12px：${JSON.stringify(metrics.undersizedText)}`);
      }
      const outside = metrics.boxes.filter((box) => box.left < -1 || box.right > viewport.width + 1 || box.top < -1 || box.bottom > viewport.height + 1);
      if (outside.length) throw new Error(`${viewport.width}x${viewport.height}@${dpr}x 控件越界：${JSON.stringify(outside)}`);
      for (const [selector, expected] of [[".mode-rail", 60], [".sidebar", 240], [".topbar", 42], [".statusbar", 24]]) {
        const box = metrics.boxes.find((entry) => entry.selector === selector);
        assertNear(selector === ".mode-rail" || selector === ".sidebar" ? box.width : box.height, expected, `${viewport.width}x${viewport.height}@${dpr}x ${selector}`);
      }
      assertNear(metrics.composerHeight, 120, `${viewport.width}x${viewport.height}@${dpr}x Composer 高度`);
      assertNear(metrics.sendSize.width, 32, `${viewport.width}x${viewport.height}@${dpr}x 发送按钮宽度`);
      assertNear(metrics.sendSize.height, 32, `${viewport.width}x${viewport.height}@${dpr}x 发送按钮高度`);
      if (metrics.titleFontSize !== "24px") throw new Error(`${viewport.width}x${viewport.height}@${dpr}x 标题字号被缩放`);
      const homeContent = metrics.boxes.find((box) => box.selector === ".home-content");
      const quickGrid = metrics.boxes.find((box) => box.selector === ".home-quick-grid");
      if (!homeContent || Math.abs(homeContent.width - 780) > 1 || homeContent.height > 400) {
        throw new Error(`${viewport.width}x${viewport.height}@${dpr}x 首页内容密度异常：${JSON.stringify(homeContent)}`);
      }
      if (!quickGrid || metrics.quickCards.length !== 3) {
        throw new Error(`${viewport.width}x${viewport.height}@${dpr}x 快速开始按钮缺失：${JSON.stringify(metrics.quickCards)}`);
      }
      for (const [index, card] of metrics.quickCards.entries()) {
        assertNear(card.top, metrics.quickCards[0].top, `${viewport.width}x${viewport.height}@${dpr}x 快速开始按钮 ${index + 1} 顶边`);
        assertNear(card.width, metrics.quickCards[0].width, `${viewport.width}x${viewport.height}@${dpr}x 快速开始按钮 ${index + 1} 宽度`);
      }
      assertNear(metrics.quickCards[0].left, quickGrid.left, `${viewport.width}x${viewport.height}@${dpr}x 快速开始左边缘`);
      assertNear(metrics.quickCards[2].right, quickGrid.right, `${viewport.width}x${viewport.height}@${dpr}x 快速开始右边缘`);
      assertNear(metrics.quickCards[1].left - metrics.quickCards[0].right, 8, `${viewport.width}x${viewport.height}@${dpr}x 快速开始第一间距`);
      assertNear(metrics.quickCards[2].left - metrics.quickCards[1].right, 8, `${viewport.width}x${viewport.height}@${dpr}x 快速开始第二间距`);

      const fileName = `ui-refinement-${viewport.width}x${viewport.height}@${dpr}x.png`;
      const screenshot = await matrixPage.screenshot({ path: join(ARTIFACT_DIR, fileName), animations: "disabled" });
      const pngWidth = screenshot.readUInt32BE(16);
      const pngHeight = screenshot.readUInt32BE(20);
      if (pngWidth !== Math.round(viewport.width * dpr) || pngHeight !== Math.round(viewport.height * dpr)) {
        throw new Error(`${fileName} 物理像素异常：${pngWidth}x${pngHeight}`);
      }
      matrix.push({ ...metrics, screenshot: fileName, pngWidth, pngHeight });
      await context.close();
    }
  }

  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const mobilePage = await mobileContext.newPage();
  await mobilePage.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
  await mobilePage.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
  await mobilePage.waitForSelector(".home-view", { timeout: 10000 });
  await waitForSessionReady(mobilePage);
  const mobileQuickStart = await mobilePage.locator(".home-quick-grid").evaluate((grid) => ({
    grid: grid.getBoundingClientRect().toJSON(),
    cards: [...grid.querySelectorAll(".home-quick-item")].map((element) => element.getBoundingClientRect().toJSON()),
  }));
  if (mobileQuickStart.cards.length !== 3) throw new Error(`390px 快速开始按钮缺失：${JSON.stringify(mobileQuickStart)}`);
  for (const [index, card] of mobileQuickStart.cards.entries()) {
    assertNear(card.width, mobileQuickStart.grid.width, `390px 快速开始按钮 ${index + 1} 宽度`);
    if (index > 0) {
      assertNear(card.top - mobileQuickStart.cards[index - 1].bottom, 10, `390px 快速开始按钮 ${index + 1} 间距`);
    }
  }
  await mobileContext.close();
  log("390px 快速开始单列布局通过");

  await page.locator(".composer textarea").fill("UI refinement smoke");
  await page.locator("button.send-button").click();
  await page.waitForSelector(".workspace-sessions .session.active", { timeout: 15000 });
  const activeStyles = await page.evaluate(() => {
    const workspace = document.querySelector(".workspace-row.active");
    const session = document.querySelector(".workspace-sessions .session.active");
    if (!workspace || !session) throw new Error("active workspace/session missing");
    const actions = session.querySelector(".session-actions");
    const time = session.querySelector(".session-time");
    if (!actions || !time) throw new Error("session row controls missing");
    return {
      workspaceBackground: getComputedStyle(workspace).backgroundColor,
      sessionBackground: getComputedStyle(session).backgroundColor,
      actionsOpacity: getComputedStyle(actions).opacity,
      timeDisplay: getComputedStyle(time).display,
    };
  });
  if (activeStyles.workspaceBackground === activeStyles.sessionBackground || activeStyles.actionsOpacity !== "0" || activeStyles.timeDisplay === "none") {
    throw new Error(`侧栏当前项层级或悬停状态异常：${JSON.stringify(activeStyles)}`);
  }
  const activeSession = page.locator(".workspace-sessions .session.active");
  await activeSession.hover();
  await page.waitForTimeout(180);
  const hoverStyles = await activeSession.evaluate((session) => ({
    actionsOpacity: getComputedStyle(session.querySelector(".session-actions")).opacity,
    timeDisplay: getComputedStyle(session.querySelector(".session-time")).display,
  }));
  if (hoverStyles.actionsOpacity !== "1" || hoverStyles.timeDisplay !== "none") {
    throw new Error(`会话行 Hover 状态异常：${JSON.stringify(hoverStyles)}`);
  }

  await writeFile(
    join(ARTIFACT_DIR, "ui-refinement-matrix.json"),
    `${JSON.stringify({ passed: true, viewports: VIEWPORTS, dprs: DPRS, matrix }, null, 2)}\n`,
  );
  log(`UI 精细化矩阵通过：${VIEWPORTS.length} 尺寸 × ${DPRS.length} DPR`);
// END LEGACY refinement
}
