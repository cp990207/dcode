export async function runWorkspaceManagement(ctx) {
  const {
    page,
    log,
    join,
    ARTIFACT_DIR,
    WORKSPACE_DIR,
    WORKSPACE_TWO,
    waitForSessionReady,
    prepareCompletedSession,
    archiveOtherSessions,
  } = ctx;
  const sessionTitle = await prepareCompletedSession(ctx, "workspace-management");
  await archiveOtherSessions(ctx);

  // BEGIN LEGACY workspace-management
    log("当前会话必须有归档入口");
    const activeActions = await page
      .locator(".workspace-sessions .session.active .session-actions button")
      .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("aria-label")));
    if (!activeActions.some((label) => label?.startsWith("归档"))) {
      throw new Error(`当前会话缺少归档入口：${activeActions.join(", ")}`);
    }

    log("会话右键菜单");
    await page.locator(".workspace-sessions .session.active").click({ button: "right" });
    await page.waitForSelector(".context-menu", { timeout: 5000 });
    const menuText = await page.locator(".context-menu").innerText();
    for (const item of ["打开会话", "重命名", "归档会话", "复制标题"]) {
      if (!menuText.includes(item)) throw new Error(`右键菜单缺少：${item}`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "context-menu.png") });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector(".context-menu"), null, { timeout: 5000 });

    log("归档当前会话并自动切换");
    const activeSessionRow = page.locator(".workspace-sessions .session.active");
    await activeSessionRow.hover();
    await activeSessionRow.locator(".session-actions button[aria-label^='归档']").click();
    await page.waitForSelector(".toast", { timeout: 5000 });
    await page.waitForFunction(
      () => document.querySelector(".title-block h1")?.textContent?.includes("新会话"),
      null,
      { timeout: 10000 },
    );
    await page.locator(".sidebar-archive-button").click();
    await page.waitForFunction(
      (title) => document.querySelector(".archived-block")?.textContent?.includes(title),
      sessionTitle,
      { timeout: 10000 },
    );
    const normalArchiveMatches = await page
      .locator(".workspace-sessions > ul.session-list > li.session")
      .filter({ hasText: sessionTitle })
      .count();
    if (normalArchiveMatches !== 0) {
      throw new Error(`归档会话仍出现在普通列表：${sessionTitle}（${normalArchiveMatches} 条）`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "archived.png") });

    log("刷新后归档会话仍只出现在归档分区");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await waitForSessionReady(page);
    await page.waitForFunction(
      (title) => {
        const normal = document.querySelector(".workspace-sessions > ul.session-list");
        const archiveCount = document.querySelector(".sidebar-archive-count");
        return normal?.textContent?.includes(title) || Boolean(archiveCount);
      },
      sessionTitle,
      { timeout: 15000 },
    );
    const normalArchiveMatchesAfterReload = await page
      .locator(".workspace-sessions > ul.session-list > li.session")
      .filter({ hasText: sessionTitle })
      .count();
    if (normalArchiveMatchesAfterReload !== 0) {
      throw new Error(`刷新后归档会话仍出现在普通列表：${sessionTitle}`);
    }
    await page.locator(".sidebar-archive-button").click();
    await page.waitForFunction(
      (title) => document.querySelector(".archived-block")?.textContent?.includes(title),
      sessionTitle,
      { timeout: 10000 },
    );
    const archivedMatchesAfterReload = await page
      .locator(".archived-block .session")
      .filter({ hasText: sessionTitle })
      .count();
    if (archivedMatchesAfterReload !== 1) {
      throw new Error(`刷新后归档列表不是唯一一条：${sessionTitle}（${archivedMatchesAfterReload} 条）`);
    }

    log("恢复归档会话");
    await page
      .locator(".archived-block .session", { hasText: sessionTitle })
      .getByRole("button", { name: "恢复" })
      .click();
    await page.waitForFunction(
      (title) => {
        const normal = document.querySelector(".workspace-sessions > ul.session-list");
        const archived = document.querySelector(".archived-block");
        return normal?.textContent?.includes(title) && !archived?.textContent?.includes(title);
      },
      sessionTitle,
      { timeout: 10000 },
    );

    log("通过目录选择器添加第二个工作区");
    await page.getByRole("button", { name: "添加工作区" }).click();
    await page.getByRole("button", { name: "浏览…" }).click();
    await page.waitForSelector(".directory-picker", { timeout: 10000 });
    await page.waitForSelector(".dp-row", { timeout: 15000 });
    const crumbs = await page.locator(".dp-crumb").count();
    if (crumbs < 1) throw new Error("目录选择器缺少面包屑");
    const quick = page.getByRole("button", { name: "当前工作区" });
    if (!(await quick.count())) throw new Error("目录选择器缺少当前工作区快捷入口");
    await quick.click();
    await page.waitForFunction(
      (workspace) => document.querySelector(".dp-selection strong")?.textContent?.includes(workspace),
      WORKSPACE_DIR.split(/[\\/]/).at(-1),
      { timeout: 15000 },
    );
    await page.getByRole("button", { name: "编辑路径" }).click();
    const pathInput = page.getByRole("textbox", { name: "目录路径" });
    await pathInput.fill(WORKSPACE_TWO.replace(/\\/g, "/"));
    await pathInput.press("Enter");
    await page.waitForFunction(
      () => document.querySelector(".dp-selection strong")?.textContent?.includes("workspace-two"),
      null,
      { timeout: 15000 },
    );
    await page.getByRole("button", { name: "选择此目录" }).click();
    await page.waitForFunction(
      () => document.querySelector(".workspace-dialog input")?.value.includes("workspace-two"),
      null,
      { timeout: 10000 },
    );
    await page.getByPlaceholder("默认取目录名").fill("第二工作区");
    await page.getByRole("button", { name: "添加并切换" }).click();
    await page.waitForFunction(
      () => document.querySelector(".workspace-row.active .workspace-label")?.textContent === "第二工作区",
      null,
      { timeout: 20000 },
    );
    await page.waitForSelector(".conn-state.connected", { timeout: 30000 });
    await waitForSessionReady(page);
    await page.screenshot({ path: join(ARTIFACT_DIR, "workspace-two.png") });

    await page.locator(".workspace-row:not(.active) .workspace-main").first().click();
    await page.waitForFunction(
      () => document.querySelector(".workspace-row.active .workspace-label")?.textContent === "workspace",
      null,
      { timeout: 20000 },
    );
    await page.waitForSelector(".workspace-sessions .session", { timeout: 15000 });
    await waitForSessionReady(page);

    await page.locator('button[aria-label="第二工作区 工作区操作"]').click();
    await page.getByRole("menuitem", { name: "移除工作区" }).click();
    await page.getByRole("button", { name: "移除", exact: true }).click();
    await page.waitForFunction(
      () => !document.querySelector(".workspace-label")?.textContent?.includes("第二工作区"),
      null,
      { timeout: 10000 },
    );
// END LEGACY workspace-management
}
