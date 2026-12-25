export async function runWorkspaceSession(ctx) {
  const {
    page,
    browser,
    log,
    SERVER_BASE,
    settleLayout,
    beginDisclosureTrace,
    endDisclosureTrace,
    waitForDisclosureState,
    assertDisclosureClose,
    assertDisclosureRapidReopen,
    readConversationGeometry,
    assertClose,
  } = ctx;

// BEGIN LEGACY workspace-session
    log("发送一条消息，得到有历史的会话");
    await page.locator(".composer textarea").fill("你好，UX E2E");
    await page.locator("button.send-button").click();

    log("检查思考过程流式展开、缓冲与排版");
    const reasoning = page.locator(".reasoning").first();
    await reasoning.waitFor({ state: "visible", timeout: 10000 });
    await page.waitForFunction(
      () => document.querySelector(".reasoning")?.getAttribute("data-state") === "streaming",
      null,
      { timeout: 10000 },
    );
    if ((await reasoning.getAttribute("data-expanded")) !== "true") {
      throw new Error("运行态思考过程未自动展开");
    }
    if ((await reasoning.getAttribute("aria-busy")) !== "true") {
      throw new Error("运行态思考过程缺少 aria-busy");
    }
    const initialReasoningLength = await reasoning
      .locator(".reasoning-text")
      .evaluate((element) => element.textContent?.length ?? 0);
    await page.waitForFunction(
      (length) => (document.querySelector(".reasoning-text")?.textContent?.length ?? 0) > length + 4,
      initialReasoningLength,
      { timeout: 5000 },
    );
    await page.waitForFunction(
      () => {
        const root = document.querySelector(".reasoning");
        const visible = document.querySelector(".reasoning-text")?.textContent?.length ?? 0;
        const canonical = Number(root?.getAttribute("data-text-length") ?? 0);
        return root?.getAttribute("data-revealing") === "true" && visible > 0 && visible < canonical;
      },
      null,
      { timeout: 5000 },
    );
    if ((await reasoning.locator(".reasoning-stream-caret").count()) !== 1) {
      throw new Error("运行态思考过程缺少流式光标");
    }
    await page.waitForSelector('.stat-pill.live .live-reading[data-live-phase="generating"]', {
      timeout: 10_000,
    });
    await page.waitForFunction(
      () => /tok\/s/.test(document.querySelector(".stat-pill.live .live-rate")?.textContent ?? ""),
      null,
      { timeout: 10_000 },
    );
    const liveGeneratingText = await page.locator(".stat-pill.live").innerText();
    if (!liveGeneratingText.includes("token")) {
      throw new Error(`实时状态栏缺少输出 Token：${liveGeneratingText}`);
    }
    await page.locator(".stat-pill.live").click();
    await page.waitForSelector(".stat-popover", { timeout: 5_000 });
    const liveGeneratingDetails = await page.locator(".stat-popover").innerText();
    for (const label of ["实时速度", "平均速度", "首字延迟", "统计口径"]) {
      if (!liveGeneratingDetails.includes(label)) {
        throw new Error(`实时 Token 明细缺少：${label}`);
      }
    }
    await page.keyboard.press("Escape");
    await page.locator('.mode-rail-item[aria-label="对话模式"]').click();
    await page.waitForSelector(".chat-code-background", { timeout: 5000 });
    if (!(await page.locator(".chat-code-background").innerText()).includes("Code 会话仍在运行")) {
      throw new Error("A03 切换到对话后未显示 Code 后台运行状态");
    }
    if (await page.locator(".composer").count()) throw new Error("A03 对话模式错误暴露 Code 停止按钮");
    await page.locator('.mode-rail-item[aria-label="Code模式"]').click();
    await page.waitForSelector(".reasoning[data-state='streaming']", { timeout: 5000 });
    const reasoningFont = await reasoning
      .locator(".reasoning-text")
      .evaluate((element) => getComputedStyle(element).fontFamily);
    await beginDisclosureTrace(page, ".reasoning");
    await page.waitForFunction(
      () => document.querySelector(".reasoning")?.getAttribute("data-state") === "complete",
      null,
      { timeout: 10000 },
    );
    await endDisclosureTrace(page, "思考自动收起");
    await page.waitForFunction(
      () => document.querySelector(".reasoning")?.getAttribute("data-expanded") === "false",
      null,
      { timeout: 10000 },
    );
    if ((await reasoning.locator(".reasoning-stream-caret").count()) !== 0) {
      throw new Error("思考完成后仍保留流式光标");
    }
    if ((await reasoning.getAttribute("data-revealing")) !== "false") {
      throw new Error("思考完成后 reveal 未追上");
    }
    const canonicalReasoningLength = Number(await reasoning.getAttribute("data-text-length"));
    await reasoning.locator(".reasoning-toggle").click();
    await page.waitForSelector(".reasoning-body", { timeout: 5000 });
    const expandedReasoning = await reasoning.locator(".reasoning-text").innerText();
    if (!expandedReasoning.includes("会话投影") || !expandedReasoning.includes("自动收起")) {
      throw new Error("展开后的思考内容不完整");
    }
    if (expandedReasoning.length !== canonicalReasoningLength) {
      throw new Error(`展开后的思考长度不一致：${expandedReasoning.length}/${canonicalReasoningLength}`);
    }
    await assertDisclosureClose(page, ".reasoning", ".reasoning-toggle", "思考披露");
    await reasoning.locator(".reasoning-toggle").click();
    await page.waitForSelector(
      '.reasoning .animated-disclosure[data-open="true"][data-animating="true"]',
      { timeout: 2000 },
    );
    await page.waitForFunction(
      () => {
        const disclosure = document.querySelector(".reasoning .animated-disclosure");
        return Boolean(
          disclosure &&
            !disclosure.hasAttribute("data-animating") &&
            getComputedStyle(disclosure).overflow === "visible",
        );
      },
      null,
      { timeout: 2000 },
    );
    log("思考披露动画、退场隔离与焦点溢出恢复通过");

    log("检查工具组、工具卡与快速反切的逐帧退场");
    const motionPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    motionPage.setDefaultTimeout(10000);
    try {
      await motionPage.goto(`${SERVER_BASE}/?visual=tools`, { waitUntil: "domcontentloaded" });
      await motionPage.waitForSelector(".tool-group-body", { timeout: 10000 });
      await assertDisclosureClose(motionPage, ".tool-card", ".tool-head", "工具卡披露");
      await assertDisclosureRapidReopen(motionPage, ".tool-card", ".tool-head", "工具卡快速反切");
      const nestedToolToggle = motionPage.locator(".tool-card").first().locator(".tool-head");
      if ((await nestedToolToggle.getAttribute("aria-expanded")) !== "true") await nestedToolToggle.click();
      await waitForDisclosureState(motionPage, ".tool-card", true, false);
      await assertDisclosureClose(motionPage, ".tool-group", ".tool-group-head", "工具组披露");

      await motionPage.locator(".tool-group-head").first().click();
      await waitForDisclosureState(motionPage, ".tool-group", true, false);
      await motionPage.emulateMedia({ reducedMotion: "reduce" });
      const reducedToolToggle = motionPage.locator(".tool-card").first().locator(".tool-head");
      if ((await reducedToolToggle.getAttribute("aria-expanded")) !== "true") await reducedToolToggle.click();
      await waitForDisclosureState(motionPage, ".tool-card", true, false);
      await reducedToolToggle.click();
      await motionPage
        .locator(".tool-card")
        .first()
        .locator(".animated-disclosure")
        .waitFor({ state: "detached", timeout: 1000 });
      await motionPage.emulateMedia({ reducedMotion: "no-preference" });
      log("工具披露 reduced motion 立即展开/卸载通过");
    } finally {
      await motionPage.close().catch(() => undefined);
    }

    await page.waitForFunction(
      (text) => document.body.innerText.includes(text),
      "UX mock reply.",
      { timeout: 30000 },
    );
    await page.waitForSelector('.stat-pill.live .live-reading[data-live-phase="idle"]', {
      timeout: 10_000,
    });
    await page.waitForSelector('.stat-pill.live .live-reading[data-live-exact="true"]', {
      timeout: 10_000,
    });
    await page.locator(".stat-pill.live").click();
    await page.waitForSelector(".stat-popover", { timeout: 5_000 });
    const settledLiveDetails = await page.locator(".stat-popover").innerText();
    if (!settledLiveDetails.includes("上次请求输出")) {
      throw new Error(`空闲状态未使用精确请求指标：${settledLiveDetails}`);
    }
    await page.keyboard.press("Escape");
    const assistantFont = await page
      .locator(".assistant-text")
      .first()
      .evaluate((element) => getComputedStyle(element).fontFamily);
    if (reasoningFont === assistantFont) {
      throw new Error(`思考与正文字体未区分：${reasoningFont}`);
    }
    log(`思考过程流式与字体区分通过：${reasoningFont}`);

    log("检查宽屏对话内容列与输入区对齐");
    for (const width of [1280, 1600]) {
      await page.setViewportSize({ width, height: 900 });
      await settleLayout(page);
      const geometry = await readConversationGeometry(page, [
        ".assistant-text",
        ".assistant-text .markdown",
        ".reasoning",
        ".composer",
        ".message.user .bubble",
      ]);
      for (const selector of [".assistant-text", ".assistant-text .markdown", ".reasoning"]) {
        const element = geometry.elements[selector];
        if (!element) throw new Error(`宽屏对话缺少元素：${selector}`);
        assertClose(element.width, geometry.contentWidth, `${width}px ${selector} 宽度`);
      }
      const composer = geometry.elements[".composer"];
      if (!composer) throw new Error("宽屏对话缺少输入区");
      assertClose(composer.left, geometry.contentLeft, `${width}px 输入区左边缘`);
      assertClose(composer.right, geometry.contentRight, `${width}px 输入区右边缘`);
      const bubble = geometry.elements[".message.user .bubble"];
      if (!bubble) throw new Error("宽屏对话缺少用户气泡");
      assertClose(bubble.right, geometry.contentRight, `${width}px 用户气泡右边缘`);
      if (bubble.width > geometry.contentWidth * 0.72 + 1) {
        throw new Error(`${width}px 用户气泡超过 72% 上限：${bubble.width}/${geometry.contentWidth}`);
      }
      if (geometry.documentScrollWidth > geometry.viewportWidth) {
        throw new Error(
          `${width}px 对话出现横向溢出：${geometry.documentScrollWidth}/${geometry.viewportWidth}`,
        );
      }
      log(
        `${width}px 内容列=${geometry.contentWidth.toFixed(1)}px，正文/Markdown/思考/输入区均占满并对齐`,
      );
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    log("检查应用外壳单一滚动层");
    const shellScroll = await page.evaluate(() => {
      const root = document.getElementById("root");
      const app = document.querySelector(".app");
      const conversation = document.querySelector(".conversation");
      if (!root || !app || !conversation) throw new Error("应用外壳滚动容器缺失");
      return {
        htmlOverflow: getComputedStyle(document.documentElement).overflow,
        bodyOverflow: getComputedStyle(document.body).overflow,
        rootOverflow: getComputedStyle(root).overflow,
        appOverflow: getComputedStyle(app).overflow,
        conversationOverflow: getComputedStyle(conversation).overflow,
        overscrollBehavior: getComputedStyle(conversation).overscrollBehavior,
        windowScrollY: window.scrollY,
      };
    });
    for (const key of ["htmlOverflow", "bodyOverflow", "rootOverflow", "appOverflow"]) {
      if (shellScroll[key] !== "hidden") {
        throw new Error(`应用外壳仍可滚动：${key}=${shellScroll[key]}`);
      }
    }
    if (shellScroll.conversationOverflow !== "auto") {
      throw new Error(`对话区不再是内部滚动容器：${shellScroll.conversationOverflow}`);
    }
    if (shellScroll.overscrollBehavior !== "contain") {
      throw new Error(`对话区未阻止滚动传递：${shellScroll.overscrollBehavior}`);
    }
    await page.evaluate(() => {
      const conversation = document.querySelector(".conversation");
      if (!conversation) throw new Error("对话区缺失");
      const probe = document.createElement("div");
      probe.dataset.layoutScrollProbe = "true";
      probe.style.height = "2400px";
      conversation.appendChild(probe);
      conversation.scrollTop = 0;
    });
    const conversationBox = await page.locator(".conversation").boundingBox();
    if (!conversationBox) throw new Error("无法读取对话区几何");
    await page.mouse.move(
      conversationBox.x + conversationBox.width / 2,
      conversationBox.y + Math.min(160, conversationBox.height / 2),
    );
    await page.mouse.wheel(0, 600);
    await page.waitForFunction(
      () => (document.querySelector(".conversation")?.scrollTop ?? 0) > 0,
      null,
      { timeout: 5000 },
    );
    const scrollProbe = await page.evaluate(() => ({
      conversationScrollTop: document.querySelector(".conversation")?.scrollTop ?? 0,
      windowScrollY: window.scrollY,
    }));
    if (scrollProbe.conversationScrollTop <= 0 || scrollProbe.windowScrollY !== 0) {
      throw new Error(`滚动边界错误：${JSON.stringify(scrollProbe)}`);
    }
    await page.evaluate(() => {
      document.querySelector("[data-layout-scroll-probe]")?.remove();
      const conversation = document.querySelector(".conversation");
      if (conversation) conversation.scrollTop = conversation.scrollHeight;
    });
    log("应用外壳不可滚动，对话区内部滚动通过");

    log("检查思考过程用户交互优先");
    await page.locator(".composer textarea").fill("再验证一次思考交互");
    await page.locator("button.send-button").click();
    const secondReasoning = page.locator(".reasoning").last();
    await page.waitForFunction(
      () => {
        const rows = document.querySelectorAll(".reasoning");
        return rows.length >= 2 && rows[rows.length - 1]?.getAttribute("data-state") === "streaming";
      },
      null,
      { timeout: 10000 },
    );
    await secondReasoning.locator(".reasoning-toggle").click();
    await page.waitForFunction(
      () => document.querySelectorAll(".reasoning")[1]?.getAttribute("data-expanded") === "false",
      null,
      { timeout: 5000 },
    );
    await page.waitForTimeout(250);
    if ((await secondReasoning.getAttribute("data-expanded")) !== "false") {
      throw new Error("流式手动收起后被自动规则强制展开");
    }
    await secondReasoning.locator(".reasoning-toggle").click();
    await page.waitForFunction(
      () => document.querySelectorAll(".reasoning")[1]?.getAttribute("data-expanded") === "true",
      null,
      { timeout: 5000 },
    );
    await page.waitForFunction(
      () => {
        const row = document.querySelectorAll(".reasoning")[1];
        return row?.getAttribute("data-state") === "complete" && row.getAttribute("data-revealing") === "false";
      },
      null,
      { timeout: 10000 },
    );
    if ((await secondReasoning.getAttribute("data-expanded")) !== "true") {
      throw new Error("完成前手动展开后被自动规则强制收起");
    }
    await secondReasoning.locator(".reasoning-toggle").click();
    await page.waitForFunction(
      () => {
        const messages = document.querySelectorAll(".message.assistant");
        return messages.length >= 2 && messages[messages.length - 1]?.textContent?.includes("UX mock reply.");
      },
      null,
      { timeout: 30000 },
    );
    log("思考过程手动收起/展开优先通过");

    await page.waitForFunction(
      () => document.querySelector(".workspace-sessions .session.active .session-title")?.textContent !== "新会话",
      null,
      { timeout: 10000 },
    );
    const sessionTitle = await page.locator(".workspace-sessions .session.active .session-title").innerText();
    log(`会话标题：${sessionTitle}`);
// END LEGACY workspace-session
}
