export async function runResponsivePerf(ctx) {
  const {
    page,
    log,
    join,
    SERVER_BASE,
    ARTIFACT_DIR,
    settleLayout,
    readConversationGeometry,
    assertClose,
  } = ctx;

// BEGIN LEGACY responsive-perf
    for (const width of [1100, 1024, 901]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${SERVER_BASE}/`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector('.app[data-session-state="ready"]', { timeout: 30000 });
      if (await page.locator(".settings-back").count()) await page.locator(".settings-back").click();
      await page.waitForSelector(".composer textarea", { timeout: 30000 });
      await page.locator(".sidebar-toggle").click();
      await page.waitForFunction(() => document.querySelector(".app")?.classList.contains("mobile-sidebar-open"));
      const responsiveSidebarWidth = await page.locator(".sidebar").evaluate((element) => element.getBoundingClientRect().width);
      await page.locator(".mobile-sidebar-backdrop").click({ position: { x: Math.max(320, width - 120), y: 100 } });
      await page.waitForFunction(() => !document.querySelector(".app")?.classList.contains("mobile-sidebar-open"));
      await page.locator(".composer textarea").fill(`状态栏几何检查 ${width}`);
      await page.locator("button.send-button").click();
      await page.waitForSelector(".statusbar .stat-pill.activity", { timeout: 30000 });
      const sidebarGeometry = await page.evaluate((measuredSidebarWidth) => {
        const bar = document.querySelector(".statusbar");
        if (!bar) throw new Error("缺少状态栏");
        return {
          overflow: bar.scrollWidth > bar.clientWidth + 1,
          sidebarWidth: measuredSidebarWidth,
          clientWidth: bar.clientWidth,
          scrollWidth: bar.scrollWidth,
        };
      }, responsiveSidebarWidth);
      if (sidebarGeometry.sidebarWidth <= 0) throw new Error(`${width}px 侧栏未展开，无法验证实际容器宽度`);
      if (sidebarGeometry.overflow) {
        throw new Error(`${width}px 侧栏展开时状态栏溢出：${JSON.stringify(sidebarGeometry)}`);
      }
      if (width === 1100) {
        await page.locator(".stat-pill.activity").click();
        await page.waitForSelector(".stat-popover", { timeout: 5000 });
        await page.keyboard.press("Control+b");
        await page.waitForTimeout(250);
        const alignment = await page.evaluate(() => {
          const trigger = document.querySelector(".stat-pill.activity")?.getBoundingClientRect();
          const panel = document.querySelector(".stat-popover")?.getBoundingClientRect();
          return {
            triggerLeft: Math.round(trigger?.left ?? -1),
            panelLeft: Math.round(panel?.left ?? -1),
          };
        });
        if (alignment.triggerLeft < 0 || Math.abs(alignment.triggerLeft - alignment.panelLeft) > 1) {
          throw new Error(`侧栏切换后状态栏浮层未跟随：${JSON.stringify(alignment)}`);
        }
        await page.keyboard.press("Control+b");
        await page.keyboard.press("Escape");
      }
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    log("会话跟随底部与回到底部");
    await page.goto(`${SERVER_BASE}/?perf=40`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conversation .turn-divider", { timeout: 30000 });
    // Fixture rows grow after first paint (content-visibility + async view
    // updates), so wait until the tail-follow intent has settled at the floor.
    await page.waitForFunction(
      () => {
        const element = document.querySelector(".conversation");
        if (!element) return false;
        const floor = element.scrollHeight - element.clientHeight;
        return floor >= 100 && floor - element.scrollTop <= 30;
      },
      null,
      { timeout: 10000 },
    );
    const initialScroll = await page.evaluate(() => {
      const element = document.querySelector(".conversation");
      return { top: element.scrollTop, floor: element.scrollHeight - element.clientHeight };
    });
    if (initialScroll.top < initialScroll.floor - 30) {
      throw new Error(`会话未默认跟随底部：${JSON.stringify(initialScroll)}`);
    }
    await page.evaluate(() => {
      const element = document.querySelector(".conversation");
      element.scrollTop = 0;
      element.dispatchEvent(new Event("scroll", { bubbles: true }));
    });
    await page.waitForSelector(".jump-to-bottom", { timeout: 5000 });
    await page.locator(".jump-to-bottom").click();
    await page.waitForFunction(
      () => {
        const element = document.querySelector(".conversation");
        return element && element.scrollHeight - element.clientHeight - element.scrollTop <= 30;
      },
      null,
      { timeout: 5000 },
    );
    if ((await page.locator(".jump-to-bottom").count()) !== 0) {
      throw new Error("回到底部后按钮未消失");
    }

    log("检查代码、表格与工具过程占满内容列");
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto(`${SERVER_BASE}/?visual=1`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".md-code", { timeout: 30000 });
    await settleLayout(page);
    const blockGeometry = await readConversationGeometry(page, [
      ".assistant-text",
      ".md-code",
      ".md-table-wrap",
    ]);
    for (const selector of [".assistant-text", ".md-code", ".md-table-wrap"]) {
      const element = blockGeometry.elements[selector];
      if (!element) throw new Error(`静态夹具缺少元素：${selector}`);
      assertClose(element.width, blockGeometry.contentWidth, `1600px ${selector} 宽度`);
    }
    if (blockGeometry.documentScrollWidth > blockGeometry.viewportWidth) {
      throw new Error(
        `1600px 静态对话出现横向溢出：${blockGeometry.documentScrollWidth}/${blockGeometry.viewportWidth}`,
      );
    }

    await page.goto(`${SERVER_BASE}/?visual=tools`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".tool-group", { timeout: 30000 });
    await settleLayout(page);
    const toolGeometry = await readConversationGeometry(page, [".tool-group"]);
    const toolGroup = toolGeometry.elements[".tool-group"];
    if (!toolGroup) throw new Error("静态工具夹具缺少工具组");
    assertClose(toolGroup.width, toolGeometry.contentWidth, "1600px 工具组宽度");
    const toolCardGeometry = await page.evaluate(() => {
      const body = document.querySelector(".tool-group-body");
      const card = body?.querySelector(".tool-card");
      if (!body || !card) throw new Error("静态工具夹具缺少工具卡正文");
      const bodyStyle = getComputedStyle(body);
      const bodyRect = body.getBoundingClientRect();
      const cardRect = card.getBoundingClientRect();
      return {
        cardWidth: cardRect.width,
        bodyContentWidth:
          bodyRect.width -
          Number.parseFloat(bodyStyle.paddingLeft) -
          Number.parseFloat(bodyStyle.paddingRight),
        documentScrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
      };
    });
    assertClose(toolCardGeometry.cardWidth, toolCardGeometry.bodyContentWidth, "1600px 工具卡宽度");
    if (toolCardGeometry.documentScrollWidth > toolCardGeometry.viewportWidth) {
      throw new Error(
        `1600px 工具过程出现横向溢出：${toolCardGeometry.documentScrollWidth}/${toolCardGeometry.viewportWidth}`,
      );
    }
    log(`1600px 代码/表格/工具组=${blockGeometry.contentWidth.toFixed(1)}px，工具卡填满组正文`);

    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto(`${SERVER_BASE}/?visual=1`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".md-code", { timeout: 30000 });
    await settleLayout(page);
    const narrowGeometry = await readConversationGeometry(page, [".assistant-text", ".md-code"]);
    for (const selector of [".assistant-text", ".md-code"]) {
      const element = narrowGeometry.elements[selector];
      if (!element) throw new Error(`窄屏夹具缺少元素：${selector}`);
      assertClose(element.width, narrowGeometry.contentWidth, `768px ${selector} 宽度`);
    }
    if (narrowGeometry.documentScrollWidth > narrowGeometry.viewportWidth) {
      throw new Error(
        `768px 对话出现横向溢出：${narrowGeometry.documentScrollWidth}/${narrowGeometry.viewportWidth}`,
      );
    }
    log("768px 内容列保持完整且无横向溢出");

    log("检查 390px 工具运行态与停止按钮可达性");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${SERVER_BASE}/?visual=tool-liveness`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".tool-live-strip", { timeout: 30000 });
    await settleLayout(page);
    const toolLivenessLayout = await page.evaluate(() => {
      const strip = document.querySelector(".tool-live-strip");
      const stop = document.querySelector(".tool-live-stop");
      if (!strip || !stop) throw new Error("390px 工具运行态或停止按钮缺失");
      const stripRect = strip.getBoundingClientRect();
      const stopRect = stop.getBoundingClientRect();
      const hit = document.elementFromPoint(
        stopRect.left + stopRect.width / 2,
        stopRect.top + stopRect.height / 2,
      );
      return {
        documentScrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
        stripLeft: stripRect.left,
        stripRight: stripRect.right,
        stopVisible:
          getComputedStyle(stop).display !== "none" &&
          getComputedStyle(stop).visibility !== "hidden" &&
          stopRect.width > 0 &&
          stopRect.height > 0,
        stopHit: Boolean(hit && (hit === stop || stop.contains(hit))),
      };
    });
    if (
      toolLivenessLayout.documentScrollWidth > toolLivenessLayout.viewportWidth ||
      toolLivenessLayout.stripLeft < 0 ||
      toolLivenessLayout.stripRight > toolLivenessLayout.viewportWidth
    ) {
      throw new Error(`390px 工具运行态横向溢出：${JSON.stringify(toolLivenessLayout)}`);
    }
    if (!toolLivenessLayout.stopVisible || !toolLivenessLayout.stopHit) {
      throw new Error(`390px 停止按钮不可见或被遮挡：${JSON.stringify(toolLivenessLayout)}`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "tool-liveness-390.png") });
    log("390px 工具运行态无横向溢出，停止按钮可点击");
    await page.setViewportSize({ width: 1280, height: 800 });
// END LEGACY responsive-perf
}
