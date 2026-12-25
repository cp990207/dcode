export async function runChat(ctx) {
  const { page, log, join, ARTIFACT_DIR } = ctx;
  await page.waitForSelector('.app[data-active-mode="chat"][data-mode-ready="true"]', { timeout: 30000 });
  await page.waitForSelector(".chat-home", { timeout: 10000 });
  if (await page.locator(".composer").count()) throw new Error("chat mode rendered the Code composer");
  if (await page.locator(".conn-state.connected").count()) throw new Error("chat cold start unexpectedly connected Code");

  const assertSearchGeometry = async (selector, compareNewButton = false) => {
    const geometry = await page.locator(selector).evaluate((label, compare) => {
      const icon = label.querySelector("svg");
      const input = label.querySelector("input");
      const button = compare ? document.querySelector(".chat-new-conversation") : null;
      if (!icon || !input || (compare && !button)) throw new Error("chat search control missing");
      const labelRect = label.getBoundingClientRect();
      const iconRect = icon.getBoundingClientRect();
      const inputRect = input.getBoundingClientRect();
      const buttonRect = button?.getBoundingClientRect();
      return {
        labelLeft: labelRect.left,
        labelRight: labelRect.right,
        labelWidth: labelRect.width,
        iconRight: iconRect.right,
        inputLeft: inputRect.left,
        inputWidth: inputRect.width,
        iconCenterY: iconRect.top + iconRect.height / 2,
        inputCenterY: inputRect.top + inputRect.height / 2,
        buttonLeft: buttonRect?.left,
        buttonRight: buttonRect?.right,
      };
    }, compareNewButton);
    if (geometry.inputWidth < 40 || geometry.inputLeft < geometry.iconRight - 1) {
      throw new Error(`chat search input wrapped or overlapped: ${JSON.stringify(geometry)}`);
    }
    if (Math.abs(geometry.iconCenterY - geometry.inputCenterY) > 1) {
      throw new Error(`chat search icon/input misaligned: ${JSON.stringify(geometry)}`);
    }
    if (compareNewButton && (
      Math.abs(geometry.labelLeft - geometry.buttonLeft) > 1 ||
      Math.abs(geometry.labelRight - geometry.buttonRight) > 1
    )) {
      throw new Error(`chat search column misaligned: ${JSON.stringify(geometry)}`);
    }
  };

  await assertSearchGeometry(".chat-sidebar-search", true);
  await page.locator(".chat-archive-toggle").click();
  await assertSearchGeometry(".chat-archive-content .chat-sidebar-search");
  await page.locator(".chat-archive-toggle").click();

  log("chat：独立搜索 Key 配置与密钥不回显");
  await page.locator('.mode-rail-footer-button[aria-label="设置"]').click();
  await page.locator(".settings-nav-item", { hasText: "对话" }).click();
  const keyInput = page.getByLabel("独立搜索 API Key");
  await keyInput.fill("deepseek-independent-secret");
  await page.getByRole("button", { name: "保存 Key", exact: true }).click();
  await page.waitForFunction(() => window.__CHAT_MOCK_STATS__.searchKeyUpdates === 1);
  if (await keyInput.inputValue() !== "") throw new Error("saved search key remained in the input");
  let searchSettings = await page.evaluate(() => window.__DCODE_CHAT_CLIENT__.getSearchSettings());
  if (!searchSettings.standalone.deepseek || JSON.stringify(searchSettings).includes("deepseek-independent-secret")) {
    throw new Error("standalone DeepSeek key metadata or secrecy contract failed");
  }
  await page.getByLabel("搜索服务").selectOption("zhipu");
  await page.waitForFunction(async () => (await window.__DCODE_CHAT_CLIENT__.getSearchSettings()).service === "zhipu");
  await keyInput.fill("zhipu-independent-secret");
  await page.getByRole("button", { name: "保存 Key", exact: true }).click();
  await page.waitForFunction(() => window.__CHAT_MOCK_STATS__.searchKeyUpdates === 2);
  searchSettings = await page.evaluate(() => window.__DCODE_CHAT_CLIENT__.getSearchSettings());
  if (!searchSettings.standalone.deepseek || !searchSettings.standalone.zhipu) {
    throw new Error("per-service standalone key metadata failed");
  }
  const settingsText = await page.locator("body").innerText();
  if (settingsText.includes("deepseek-independent-secret") || settingsText.includes("zhipu-independent-secret")) {
    throw new Error("search key was rendered back to the page");
  }
  await page.locator(".settings-back").click();
  await page.waitForSelector(".chat-home", { timeout: 5000 });

  const input = page.locator(".chat-composer textarea");
  await input.fill("跨新建保留的草稿");
  await page.keyboard.press("Control+n");
  if (await input.inputValue() !== "跨新建保留的草稿") throw new Error("Ctrl+N cleared the chat draft");
  await page.getByRole("button", { name: "查最新消息", exact: true }).click();
  await page.getByRole("button", { name: "替换", exact: true }).click();
  if (!(await input.inputValue()).includes("热门科技新闻")) throw new Error("quick start did not fill the draft");
  await input.fill("");

  log("chat：模型按需自动检索、可选确认开关与关闭零检索");
  await input.fill("这周六，云城有哪些展览开到晚上？");
  await page.locator(".chat-send-button").click();
  await page.waitForFunction(() => document.querySelectorAll(".chat-citation").length === 1, undefined, { timeout: 10000 });
  if (await page.locator(".chat-search-auth").count()) throw new Error("auto search unexpectedly opened a confirmation dialog");
  if (await page.evaluate(() => window.__CHAT_MOCK_STATS__.searchCalls) !== 1) throw new Error("first search count mismatch");

  await input.fill("哪一场需要预约？");
  await page.locator(".chat-send-button").click();
  await page.waitForFunction(() => document.querySelectorAll(".chat-turn").length === 2 && document.querySelectorAll(".chat-assistant-message")[1]?.textContent?.includes("预约"), undefined, { timeout: 10000 });
  if (await page.evaluate(() => window.__CHAT_MOCK_STATS__.searchCalls) !== 2) throw new Error("follow-up search count mismatch");

  await input.fill("把刚才的安排缩成一条微信。");
  await page.locator(".chat-send-button").click();
  await page.waitForFunction(() => document.querySelectorAll(".chat-turn").length === 3 && document.querySelectorAll(".chat-assistant-message")[2]?.textContent?.includes("云城美术馆"), undefined, { timeout: 10000 });
  if (await page.evaluate(() => window.__CHAT_MOCK_STATS__.searchCalls) !== 2) throw new Error("rewrite unexpectedly searched");

  await page.locator(".chat-citation").first().click();
  await page.waitForSelector(".chat-source-drawer", { timeout: 5000 });
  await page.waitForSelector('.chat-source-item[data-selected="true"]', { timeout: 5000 });
  if (!(await page.locator(".chat-source-drawer").innerText()).includes("检索于")) throw new Error("source drawer missing retrieval time");
  await page.getByRole("button", { name: "关闭来源面板", exact: true }).click();

  log("chat：手动开启搜索前确认后可编辑模型检索词");
  await page.locator('.mode-rail-footer-button[aria-label="设置"]').click();
  await page.locator(".settings-nav-item", { hasText: "对话" }).click();
  let confirmToggle = page.getByLabel("每次搜索前让我确认检索词");
  await confirmToggle.check();
  await page.waitForFunction(async () => (await window.__DCODE_CHAT_CLIENT__.getSearchSettings()).confirmBeforeSearch === true);
  await page.locator(".settings-back").click();
  await page.waitForSelector(".chat-composer textarea", { timeout: 5000 });
  await page.locator(".chat-composer textarea").fill("帮我核实一下今天的活动安排");
  await page.locator(".chat-send-button").click();
  await page.waitForSelector(".chat-search-auth", { timeout: 5000 });
  const suggestedQuery = await page.locator(".chat-search-auth textarea").inputValue();
  if (!suggestedQuery.includes("云城") || suggestedQuery.includes("帮我核实一下")) {
    throw new Error(`confirmation dialog did not show model query: ${suggestedQuery}`);
  }
  if (await page.evaluate(() => window.__CHAT_MOCK_STATS__.searchCalls) !== 2) {
    throw new Error("confirmed search ran before user approval");
  }
  await page.getByRole("button", { name: "允许本次", exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll(".chat-turn").length === 4 && document.querySelectorAll(".chat-assistant-message")[3]?.textContent?.includes("云城美术馆"), undefined, { timeout: 10000 });
  if (await page.evaluate(() => window.__CHAT_MOCK_STATS__.searchCalls) !== 3) throw new Error("confirmed search count mismatch");

  await page.locator('.mode-rail-footer-button[aria-label="设置"]').click();
  await page.locator(".settings-nav-item", { hasText: "对话" }).click();
  confirmToggle = page.getByLabel("每次搜索前让我确认检索词");
  await confirmToggle.uncheck();
  await page.waitForFunction(async () => (await window.__DCODE_CHAT_CLIENT__.getSearchSettings()).confirmBeforeSearch === false);
  await page.locator(".settings-back").click();
  await page.waitForSelector(".chat-composer textarea", { timeout: 5000 });
  const restoredInput = page.locator(".chat-composer textarea");
  await page.getByLabel("联网模式").selectOption("off");
  await restoredInput.fill("今天的最新消息");
  await page.locator(".chat-send-button").click();
  await page.waitForFunction(() => document.querySelectorAll(".chat-turn").length === 5, undefined, { timeout: 10000 });
  if (await page.evaluate(() => window.__CHAT_MOCK_STATS__.searchCalls) !== 3) throw new Error("off mode issued a search request");

  log("chat：停止、草稿恢复与窄屏来源面板");
  await input.fill("请生成一段长回答用于停止测试");
  await page.locator(".chat-send-button").click();
  await page.getByRole("button", { name: "停止回答", exact: true }).waitFor({ timeout: 5000 });
  await page.getByRole("button", { name: "停止回答", exact: true }).click();
  await page.waitForFunction(() => document.body.innerText.includes("已停止"), undefined, { timeout: 5000 });
  await input.fill("停止后继续输入的新草稿");
  await page.keyboard.press("Control+n");
  if (await input.inputValue() !== "停止后继续输入的新草稿") throw new Error("new chat lost the post-stop draft");
  await page.keyboard.press("Control+2");
  if (await input.inputValue() !== "停止后继续输入的新草稿") throw new Error("mode round-trip lost the chat draft");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.mode-rail-item[aria-label="对话模式"]').click();
  await page.waitForSelector(".chat-home", { timeout: 5000 });
  if (!(await page.locator(".app").evaluate((element) => element.classList.contains("mobile-sidebar-open")))) {
    await page.locator(".sidebar-toggle").click();
  }
  await page.waitForSelector(".app.mobile-sidebar-open .chat-sidebar");
  await page.waitForFunction(() => {
    const sidebar = document.querySelector(".chat-sidebar");
    if (!sidebar) return false;
    const rect = sidebar.getBoundingClientRect();
    return rect.left >= 0 && rect.right <= innerWidth + 1;
  });
  const sidebarGeometry = await page.locator(".chat-sidebar").evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, viewport: innerWidth };
  });
  if (sidebarGeometry.left < -1 || sidebarGeometry.right > sidebarGeometry.viewport + 1) {
    throw new Error(`chat narrow sidebar overflow: ${JSON.stringify(sidebarGeometry)}`);
  }
  await assertSearchGeometry(".chat-sidebar-search", true);
  await page.locator('.chat-sidebar button[aria-label="收起侧边栏"]').click();
  const geometry = await page.locator(".chat-home-content").evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, width: rect.width, viewport: innerWidth, overflow: document.documentElement.scrollWidth > innerWidth };
  });
  if (geometry.overflow || geometry.left < 0 || geometry.right > geometry.viewport + 1 || geometry.width > 366) {
    throw new Error(`chat narrow layout overflow: ${JSON.stringify(geometry)}`);
  }
  await page.screenshot({ path: join(ARTIFACT_DIR, "chat-home-390.png"), animations: "disabled" });
  log(`chat：完成，检索调用=${await page.evaluate(() => window.__CHAT_MOCK_STATS__.searchCalls)}`);
}
