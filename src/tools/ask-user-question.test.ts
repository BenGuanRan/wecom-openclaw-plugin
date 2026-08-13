import { afterEach, describe, expect, it, vi } from "vitest";
import { handleWeComAskUserCardEvent, _testing } from "./ask-user-question.js";

const OPTIONS = [
  { label: "数据开发节点", description: "发布数据开发节点" },
  { label: "工作流", description: "发布工作流" },
  { label: "资源文件", description: "发布资源文件" },
  { label: "其他", description: "其他发布对象" },
];

function buildQuestion(renderType: "auto" | "button" | "vote" | "dropdown") {
  return {
    question: "请选择发布对象",
    header: "发布对象",
    options: OPTIONS,
    multiSelect: false,
    renderType,
  };
}

describe("wecom ask-user card rendering", () => {
  afterEach(() => {
    _testing.resetState();
    vi.useRealTimers();
  });

  it("renders an explicitly requested dropdown as multiple_interaction", () => {
    const card = _testing.buildAskUserCard({
      questionId: "dropdown-1",
      questionIndex: 0,
      question: buildQuestion("dropdown"),
    });

    expect(card).toMatchObject({
      card_type: "multiple_interaction",
      task_id: "ask_user_dropdown-1_q0",
      main_title: {
        title: "发布对象",
        desc: "请选择发布对象",
      },
      select_list: [
        {
          question_key: "ask_user_dropdown-1_q0",
          title: "发布对象",
          option_list: [
            { id: "opt0", text: "数据开发节点" },
            { id: "opt1", text: "工作流" },
            { id: "opt2", text: "资源文件" },
            { id: "opt3", text: "其他" },
          ],
        },
      ],
      submit_button: {
        text: "提交",
        key: "wecom_ask_user:dropdown-1:q0",
      },
    });
  });

  it("honors an explicit vote request even for a small single-select question", () => {
    const card = _testing.buildAskUserCard({
      questionId: "vote-1",
      questionIndex: 0,
      question: buildQuestion("vote"),
    });

    expect(card.card_type).toBe("vote_interaction");
    expect(card).toHaveProperty("checkbox.mode", 0);
  });

  it("keeps the backward-compatible auto rendering for a small single-select question", () => {
    const card = _testing.buildAskUserCard({
      questionId: "auto-1",
      questionIndex: 0,
      question: buildQuestion("auto"),
    });

    expect(card.card_type).toBe("button_interaction");
  });

  it("keeps renderType optional for existing callers and defaults it to auto", () => {
    const required = _testing.parameters.properties.questions.items.required;
    expect(required).not.toContain("renderType");

    const normalized = _testing.normalizeQuestions({
      questions: [
        {
          question: "请选择发布对象",
          header: "发布对象",
          options: OPTIONS,
          multiSelect: false,
        },
      ],
    });

    expect(normalized).toMatchObject({
      ok: true,
      questions: [{ renderType: "auto" }],
    });
  });
});

describe("wecom ask-user pending replacement", () => {
  afterEach(() => {
    _testing.resetState();
    vi.useRealTimers();
  });

  it("invalidates the previous pending question in the same OpenClaw session", () => {
    vi.useFakeTimers();
    const base = {
      accountId: "default",
      chatId: "BenGuanRan",
      chatType: "single" as const,
      senderUserId: "BenGuanRan",
      sessionKey: "agent:dataworks-ops:wecom:direct:benguanran",
      questions: [buildQuestion("button")],
      cards: [
        {
          questionIndex: 0,
          taskId: "ask_user_old_q0",
          cardType: "button_interaction",
        },
      ],
    };

    _testing.storePendingQuestion({ ...base, questionId: "old" });
    _testing.storePendingQuestion({
      ...base,
      questionId: "new",
      cards: [
        {
          questionIndex: 0,
          taskId: "ask_user_new_q0",
          cardType: "button_interaction",
        },
      ],
    });

    const outcome = handleWeComAskUserCardEvent({
      accountId: "default",
      runtime: {},
      body: {
        msgtype: "event",
        from: { userid: "BenGuanRan" },
        event: {
          eventtype: "template_card_event",
          template_card_event: {
            task_id: "ask_user_old_q0",
            event_key: "wecom_ask_user:old:q0:opt0",
          },
        },
      },
    });

    expect(outcome).toEqual({ status: "consumed", reason: "expired_or_answered" });
  });
});
