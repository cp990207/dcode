export async function runComposerModel(ctx) {
  const {
    page,
    log,
    join,
    ARTIFACT_DIR,
    assertPopoverAnchored,
    prepareCompletedSession,
  } = ctx;
  await prepareCompletedSession(ctx, "composer-model");

  // BEGIN LEGACY composer-model
    log("中性气泡、输入聚焦反馈与加号几何");
    const surface = await page.evaluate(() => {
      const bubble = document.querySelector(".bubble");
      const composer = document.querySelector(".composer");
      const model = document.querySelector(".model-trigger");
      const add = document.querySelector('button[aria-label="添加工作区"]');
      const svg = add?.querySelector("svg");
      if (!bubble || !composer || !model || !add || !svg) throw new Error("缺少关键控件");
      const bubbleStyle = getComputedStyle(bubble);
      const modelStyle = getComputedStyle(model);
      const b = add.getBoundingClientRect();
      const s = svg.getBoundingClientRect();
      const rgb = bubbleStyle.backgroundColor.match(/\d+/g)?.map(Number) ?? [];
      return {
        bubbleBg: bubbleStyle.backgroundColor,
        bubbleSpread: rgb.length >= 3 ? Math.max(...rgb.slice(0, 3)) - Math.min(...rgb.slice(0, 3)) : 99,
        bubbleShadow: bubbleStyle.boxShadow,
        bubbleRadius: bubbleStyle.borderRadius,
        modelHeight: modelStyle.height,
        modelRadius: modelStyle.borderRadius,
        plusWidth: b.width,
        plusHeight: b.height,
        plusDx: Math.abs(b.x + b.width / 2 - (s.x + s.width / 2)),
        plusDy: Math.abs(b.y + b.height / 2 - (s.y + s.height / 2)),
      };
    });
    if (surface.bubbleSpread > 10) throw new Error(`用户气泡不是中性色：${surface.bubbleBg}`);
    if (!surface.bubbleShadow.includes("inset")) throw new Error("用户气泡缺少内描边");
    if (surface.bubbleRadius !== "16px") throw new Error(`用户气泡圆角异常：${surface.bubbleRadius}`);
    if (surface.modelHeight !== "28px" || surface.modelRadius !== "7px") {
      throw new Error(`模型触发器尺寸异常：${surface.modelHeight}/${surface.modelRadius}`);
    }
    if (surface.plusWidth < 24 || surface.plusHeight < 24) throw new Error("添加工作区点击区小于 24px");
    if (surface.plusDx > 0.5 || surface.plusDy > 0.5) {
      throw new Error(`添加工作区图标偏移：dx=${surface.plusDx}, dy=${surface.plusDy}`);
    }
    const composerBeforeFocus = await page.evaluate(() => {
      const style = getComputedStyle(document.querySelector(".composer"));
      const matrix = new DOMMatrixReadOnly(style.transform);
      return {
        border: style.borderColor,
        shadow: style.boxShadow,
        translateY: matrix.m42,
      };
    });
    await page.locator(".composer textarea").click();
    await page.waitForTimeout(300);
    const composerAfterFocus = await page.evaluate(() => {
      const style = getComputedStyle(document.querySelector(".composer"));
      const matrix = new DOMMatrixReadOnly(style.transform);
      return {
        border: style.borderColor,
        shadow: style.boxShadow,
        translateY: matrix.m42,
      };
    });
    if (
      composerAfterFocus.border === composerBeforeFocus.border ||
      composerAfterFocus.shadow !== "none" ||
      composerAfterFocus.translateY !== 0
    ) {
      throw new Error(
        `输入区聚焦缺少边框、柔光或上浮反馈：before=${JSON.stringify(composerBeforeFocus)} after=${JSON.stringify(composerAfterFocus)}`,
      );
    }
    await page.locator(".conversation").click({ position: { x: 20, y: 20 } });

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator(".composer textarea").focus();
    const reducedComposer = await page.locator(".composer").evaluate((composer) => {
      const style = getComputedStyle(composer);
      return { transform: style.transform, transition: style.transitionDuration };
    });
    const reducedTransitionSeconds = Number.parseFloat(reducedComposer.transition);
    if (
      reducedComposer.transform !== "none" ||
      !Number.isFinite(reducedTransitionSeconds) ||
      reducedTransitionSeconds > 0.001
    ) {
      throw new Error(`reduced motion 下输入区仍有位移或过渡：${JSON.stringify(reducedComposer)}`);
    }
    await page.emulateMedia({ reducedMotion: "no-preference" });

    log("输入区斜杠命令面板");
    const composerInput = page.locator(".composer textarea");
    await composerInput.fill("/");
    await page.waitForSelector(".composer-command-menu", { timeout: 5000 });
    const slashMenuText = await page.locator(".composer-command-menu").innerText();
    if (!slashMenuText.includes("命令")) throw new Error(`斜杠面板缺少命令分组：${slashMenuText}`);
    if (!slashMenuText.includes("输入内容以搜索命令、技能或子智能体")) {
      throw new Error("斜杠面板缺少搜索提示");
    }
    await composerInput.press("ArrowDown");
    await composerInput.press("Enter");
    const firstPick = await composerInput.inputValue();
    if (!firstPick.startsWith("/")) throw new Error(`斜杠面板首次选中未填回：${firstPick}`);
    if ((await page.locator(".composer-command-menu").count()) !== 0) {
      throw new Error("斜杠面板选中后未关闭");
    }

    await composerInput.fill("/comp");
    await page.waitForSelector(".composer-command-menu", { timeout: 5000 });
    const slashOptions = await page.locator(".composer-command-item").allInnerTexts();
    if (!slashOptions.some((text) => text.includes("/compact"))) {
      throw new Error(`斜杠过滤未命中 /compact：${slashOptions.join(" | ")}`);
    }
    const compactOption = page.locator(".composer-command-item").filter({
      has: page.locator(".composer-command-name", { hasText: /^\/compact\s*$/ }),
    });
    if ((await compactOption.count()) !== 1) {
      throw new Error(`斜杠过滤后 /compact 选项不唯一：${slashOptions.join(" | ")}`);
    }
    await compactOption.click();
    const compactPick = await composerInput.inputValue();
    if (!compactPick.startsWith("/compact ")) {
      throw new Error(`/compact 未正确填入：${compactPick}`);
    }

    await composerInput.fill("/");
    await page.waitForSelector(".composer-command-menu", { timeout: 5000 });
    await composerInput.press("Escape");
    if ((await page.locator(".composer-command-menu").count()) !== 0) {
      throw new Error("Esc 未关闭斜杠面板");
    }
    if ((await composerInput.inputValue()) !== "/") {
      throw new Error("Esc 关闭斜杠面板时改动了草稿");
    }
    await composerInput.fill("");

    log("输入框 IME Enter 与 280px 自适应");
    await composerInput.fill("中文输入测试");
    await page.evaluate(() => {
      const element = document.querySelector(".composer textarea");
      element.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
      element.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          code: "Enter",
          keyCode: 229,
          which: 229,
          bubbles: true,
          cancelable: true,
          isComposing: true,
        }),
      );
    });
    await page.waitForTimeout(120);
    if ((await composerInput.inputValue()) !== "中文输入测试") {
      throw new Error("IME composing 期间按 Enter 误发送了消息");
    }
    await page.evaluate(() => {
      document
        .querySelector(".composer textarea")
        .dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "" }));
    });
    await composerInput.fill("");
    const shortHeight = await composerInput.evaluate(
      (element) => element.getBoundingClientRect().height,
    );
    await composerInput.fill(
      Array.from({ length: 20 }, (_, index) => `line ${index + 1}`).join("\n"),
    );
    const tallHeight = await composerInput.evaluate(
      (element) => element.getBoundingClientRect().height,
    );
    if (tallHeight <= shortHeight + 40) {
      throw new Error(`输入框未随内容增高：${shortHeight} -> ${tallHeight}`);
    }
    if (Math.abs(tallHeight - 280) > 1) {
      throw new Error(`输入框未精确封顶在 280px：${tallHeight}`);
    }
    await composerInput.fill("");

    log("模型两级菜单");
    await page.locator(".model-trigger").click();
    await page.waitForSelector(".model-popover", { timeout: 10000 });
    await assertPopoverAnchored(page, ".model-popover", ".model-trigger", "模型菜单");
    const modelRootText = await page.locator(".model-popover").innerText();
    for (const label of ["模型", "推理等级"]) {
      if (!modelRootText.includes(label)) throw new Error(`模型根面板缺少：${label}`);
    }
    await page.screenshot({ path: join(ARTIFACT_DIR, "model-menu.png") });

    await page.locator(".mp-cell", { hasText: "模型" }).first().click();
    await page.waitForSelector(".mp-pane", { timeout: 5000 });
    const modelOptions = await page.locator(".mp-option").allInnerTexts();
    if (!modelOptions.some((text) => text.includes("Mock Model 2"))) {
      throw new Error(`模型列表缺少第二模型：${modelOptions.join(", ")}`);
    }
    await page.keyboard.press("Escape");
    await page.waitForSelector(".mp-cell", { timeout: 5000 });
    if ((await page.locator(".mp-pane").count()) !== 0) {
      throw new Error("Escape 未返回模型根面板");
    }

    await page.locator(".mp-cell", { hasText: "模型" }).first().click();
    await page.waitForSelector(".mp-pane", { timeout: 5000 });
    await page.locator(".mp-option", { hasText: "Mock Model 2" }).click();
    await page.waitForFunction(
      () => document.querySelector(".model-trigger")?.textContent?.includes("Mock Model 2"),
      null,
      { timeout: 20000 },
    );
    if ((await page.locator(".model-popover").count()) !== 0) {
      throw new Error("模型切换后菜单未关闭");
    }

    await page.locator(".model-trigger").click();
    await page.waitForSelector(".model-popover", { timeout: 5000 });
    await page.locator(".mp-cell", { hasText: "推理等级" }).click();
    await page.waitForSelector(".mp-pane", { timeout: 5000 });
    await page.locator(".mp-option", { hasText: "Max" }).click();
    await page.waitForFunction(
      () => {
        const text = document.querySelector(".model-trigger")?.textContent ?? "";
        return text.includes("Mock Model 2") && text.includes("Max");
      },
      null,
      { timeout: 20000 },
    );
    log("模型切换与推理等级通过");
// END LEGACY composer-model
}
