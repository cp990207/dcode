import { describe, expect, it } from "vitest";
import { applyDeltas, applySessionsDelta, applySnapshot, emptyView } from "./rows";

describe("conversation projection", () => {
  it("loads a snapshot", () => {
    const view = applySnapshot({
      meta: { title: "hello" },
      usage: { cumulative: { outputTokens: 3 } },
      control: { phase: "draft" },
      config: { model: "mock-model" },
      revision: 7,
      logEpoch: "epoch-a",
      rows: { totalCount: 9, firstRowId: 1, window: [{ rowId: 2, kind: "assistantText" }, { rowId: 1, kind: "userInput" }] },
      pendingInteractions: [],
    });

    expect(view.meta.title).toBe("hello");
    expect(view.rows.map((row) => row.rowId)).toEqual([1, 2]);
    expect(view.rowsWindow).toEqual({ totalCount: 9, firstRowId: 1 });
    expect(view.revision).toBe(7);
    expect(view.logEpoch).toBe("epoch-a");
  });

  it("preserves background works and the UI clock calibration", () => {
    const backgroundWorks = [
      {
        workId: "work-1",
        kind: "bash",
        title: "tests",
        status: "running",
        startedAt: 1000,
        cancellable: true,
        anchorRowId: null,
      },
    ];
    const serverClock = { offsetMs: 12, errorMs: 1, measuredAt: 2000, expiresAt: 62_000 };
    const view = applySnapshot(
      { rows: { window: [] }, backgroundWorks },
      { serverClock },
    );

    expect(view.backgroundWorks).toEqual(backgroundWorks);
    expect(view.serverClock).toEqual(serverClock);
  });

  it("replaces and clears background works through state updates", () => {
    let view = applySnapshot({
      rows: { window: [] },
      backgroundWorks: [
        {
          workId: "work-1",
          kind: "bash",
          title: "tests",
          status: "running",
          startedAt: 1000,
          anchorRowId: null,
        },
      ],
    });
    view = applyDeltas(view, [
      {
        op: "state.updated",
        patch: {
          backgroundWorks: [
            {
              workId: "work-1",
              kind: "bash",
              title: "tests",
              status: "resultPending",
              startedAt: 1000,
              endedAt: 2000,
              anchorRowId: null,
            },
          ],
        },
      },
    ]);
    expect(view.backgroundWorks[0].status).toBe("resultPending");

    view = applyDeltas(view, [{ op: "state.updated", patch: { backgroundWorks: [] } }]);
    expect(view.backgroundWorks).toEqual([]);
  });

  it("counts newly appended rows without double-counting upserts", () => {
    let view = applySnapshot({
      rows: { totalCount: 5, firstRowId: 4, window: [{ rowId: 4, kind: "userInput" }] },
    });
    view = applyDeltas(view, [
      { op: "row.appended", row: { rowId: 5, kind: "assistantText" } },
      { op: "row.upserted", row: { rowId: 5, kind: "assistantText", text: "done" } },
      { op: "row.appended", row: { rowId: 6, kind: "toolCall" } },
    ]);

    expect(view.rowsWindow).toEqual({ totalCount: 7, firstRowId: 4 });
  });

  it("ignores upserts for rows outside the loaded window", () => {
    const view = applySnapshot({
      rows: { totalCount: 5, firstRowId: 4, window: [{ rowId: 4, kind: "userInput" }] },
    });

    const next = applyDeltas(view, [
      { op: "row.upserted", row: { rowId: 3, kind: "assistantText", text: "evicted" } },
    ]);

    expect(next.rows).toEqual(view.rows);
    expect(next.rowsWindow).toEqual({ totalCount: 5, firstRowId: 4 });
  });

  it("removes a rewind tail and decrements only the loaded rows it removes", () => {
    const view = applySnapshot({
      rows: {
        totalCount: 6,
        firstRowId: 1,
        window: [
          { rowId: 1, kind: "userInput" },
          { rowId: 2, kind: "assistantText" },
          { rowId: 3, kind: "toolCall" },
        ],
      },
    });

    const next = applyDeltas(view, [{ op: "row.removed", fromRowId: 3 }]);

    expect(next.rows.map((row) => row.rowId)).toEqual([1, 2]);
    expect(next.rowsWindow).toEqual({ totalCount: 5, firstRowId: 1 });
  });

  it("clears an entire rewound branch and lets the next append reset its anchor", () => {
    const view = applySnapshot({
      rows: { totalCount: 3, firstRowId: 1, window: [{ rowId: 1, kind: "userInput" }] },
    });

    const rewound = applyDeltas(view, [{ op: "row.removed", fromRowId: 1 }]);
    expect(rewound.rows).toEqual([]);
    expect(rewound.rowsWindow).toEqual({ totalCount: 0, firstRowId: null });

    const appended = applyDeltas(rewound, [
      { op: "row.appended", row: { rowId: 4, kind: "userInput" } },
    ]);
    expect(appended.rows.map((row) => row.rowId)).toEqual([4]);
    expect(appended.rowsWindow).toEqual({ totalCount: 1, firstRowId: 4 });
  });

  it("tracks revision and logEpoch from state updates", () => {
    let view = applySnapshot({ revision: 1, logEpoch: "epoch-a", rows: { window: [] } });
    view = applyDeltas(view, [
      { op: "state.updated", patch: { revision: 2 } },
      { op: "state.updated", patch: { logEpoch: "epoch-b", revision: 1 } },
    ]);

    expect(view.revision).toBe(1);
    expect(view.logEpoch).toBe("epoch-b");
  });

  it("applies appended rows, text deltas and state updates", () => {
    let view = emptyView();
    view = applyDeltas(view, [
      { op: "row.appended", row: { rowId: 1, kind: "assistantText", text: "he" } },
      { op: "row.delta", rowId: 1, path: "text", append: "llo" },
      { op: "state.updated", patch: { usage: { cumulative: { outputTokens: 5 } } } },
    ]);

    expect(view.rows[0].text).toBe("hello");
    expect(view.usage.cumulative.outputTokens).toBe(5);
  });

  it("accumulates reasoning deltas before the row settles", () => {
    let view = emptyView();
    view = applyDeltas(view, [
      { op: "row.appended", row: { rowId: 1, kind: "reasoning", state: "streaming", text: "" } },
      { op: "row.delta", rowId: 1, path: "text", append: "First " },
      { op: "row.delta", rowId: 1, path: "text", append: "thought" },
    ]);

    expect(view.rows[0]).toMatchObject({ kind: "reasoning", state: "streaming", text: "First thought" });

    view = applyDeltas(view, [
      { op: "row.upserted", row: { rowId: 1, kind: "reasoning", state: "complete", text: "First thought" } },
    ]);

    expect(view.rows[0]).toMatchObject({ state: "complete", text: "First thought" });
  });

  it("replaces rows on upsert and accumulates tool input", () => {
    let view = applyDeltas(emptyView(), [
      { op: "row.appended", row: { rowId: 1, kind: "toolCall", inputText: "{\"a\":" } },
      { op: "row.delta", rowId: 1, path: "inputText", append: "1}" },
      { op: "row.upserted", row: { rowId: 1, kind: "toolCall", inputText: "{}", status: "success" } },
    ]);

    expect(view.rows[0].status).toBe("success");
    expect(view.rows[0].inputText).toBe("{}");
  });

  it("applies sessions-index deltas", () => {
    const sessions = applySessionsDelta(
      [{ sessionId: "a", title: "A" }],
      [
        { op: "session.upserted", session: { sessionId: "b", title: "B" } },
        { op: "session.upserted", session: { sessionId: "a", title: "A2" } },
        { op: "session.removed", sessionId: "b" },
      ],
    );

    expect(sessions).toEqual([{ sessionId: "a", title: "A2" }]);
  });
});
