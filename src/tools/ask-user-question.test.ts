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

  it("groups up to three dropdown questions into one multiple_interaction card", () => {
    const questions = [
      { ...buildQuestion("dropdown"), question: "请选择执行频率", header: "执行频率" },
      { ...buildQuestion("dropdown"), question: "请选择执行时间", header: "执行时间" },
      { ...buildQuestion("dropdown"), question: "请选择巡检范围", header: "巡检范围" },
    ];

    const cards = _testing.buildAskUserCards({ questionId: "form-1", questions });

    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      questionIndices: [0, 1, 2],
      card: {
        card_type: "multiple_interaction",
        task_id: "ask_user_form-1_q0",
        select_list: [
          { question_key: "ask_user_form-1_q0", title: "执行频率" },
          { question_key: "ask_user_form-1_q1", title: "执行时间" },
          { question_key: "ask_user_form-1_q2", title: "巡检范围" },
        ],
        submit_button: { text: "提交", key: "wecom_ask_user:form-1:q0" },
      },
    });
  });

  it("splits dropdown questions into cards of at most three selectors", () => {
    const questions = Array.from({ length: 4 }, (_, index) => ({
      ...buildQuestion("dropdown"),
      question: `请选择字段 ${index + 1}`,
      header: `字段 ${index + 1}`,
    }));

    const cards = _testing.buildAskUserCards({ questionId: "form-2", questions });

    expect(cards.map(({ questionIndices, card }) => ({
      questionIndices,
      selectorCount: card.select_list?.length ?? 0,
    }))).toEqual([
      { questionIndices: [0, 1, 2], selectorCount: 3 },
      { questionIndices: [3], selectorCount: 1 },
    ]);
  });
});

describe("wecom ask-user grouped dropdown answers", () => {
  afterEach(() => {
    _testing.resetState();
    vi.useRealTimers();
  });

  it("collects all selectors from one submit callback and resumes once", () => {
    vi.useFakeTimers();
    const questions = [
      {
        question: "请选择执行频率",
        header: "执行频率",
        options: [
          { label: "每小时", description: "每小时执行" },
          { label: "每天", description: "每天执行" },
        ],
        multiSelect: false,
        renderType: "dropdown" as const,
      },
      {
        question: "请选择执行时间",
        header: "执行时间",
        options: [
          { label: "整点", description: "整点执行" },
          { label: "半点", description: "半点执行" },
        ],
        multiSelect: false,
        renderType: "dropdown" as const,
      },
      {
        question: "请选择巡检范围",
        header: "巡检范围",
        options: [
          { label: "全部任务", description: "巡检全部任务" },
          { label: "失败任务", description: "仅巡检失败任务" },
        ],
        multiSelect: false,
        renderType: "dropdown" as const,
      },
    ];
    const [{ questionIndices, card }] = _testing.buildAskUserCards({
      questionId: "form-answer",
      questions,
    });
    _testing.storePendingQuestion({
      questionId: "form-answer",
      accountId: "default",
      chatId: "BenGuanRan",
      chatType: "single",
      senderUserId: "BenGuanRan",
      sessionKey: "agent:dataworks-ops:wecom:direct:benguanran",
      questions,
      cards: [{
        questionIndices,
        taskId: card.task_id!,
        cardType: card.card_type,
      }],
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
            task_id: "ask_user_form-answer_q0",
            event_key: "wecom_ask_user:form-answer:q0",
            selected_items: {
              selected_item: [
                { question_key: "ask_user_form-answer_q0", option_ids: { option_id: ["opt0"] } },
                { question_key: "ask_user_form-answer_q1", option_ids: { option_id: ["opt1"] } },
                { question_key: "ask_user_form-answer_q2", option_ids: { option_id: ["opt1"] } },
              ],
            },
          },
        },
      },
    });

    expect(outcome).toEqual({
      status: "answered",
      answerText: [
        "用户回答了你的问题（通过企业微信交互卡片）:",
        "- 执行频率: 每小时",
        "- 执行时间: 半点",
        "- 巡检范围: 失败任务",
      ].join("\n"),
    });
  });

  it("waits for every grouped card before resuming the agent", () => {
    vi.useFakeTimers();
    const questions = Array.from({ length: 4 }, (_, index) => ({
      question: `请选择字段 ${index + 1}`,
      header: `字段 ${index + 1}`,
      options: [
        { label: `选项 ${index + 1}A`, description: "选项 A" },
        { label: `选项 ${index + 1}B`, description: "选项 B" },
      ],
      multiSelect: false,
      renderType: "dropdown" as const,
    }));
    const builtCards = _testing.buildAskUserCards({ questionId: "form-split", questions });
    _testing.storePendingQuestion({
      questionId: "form-split",
      accountId: "default",
      chatId: "BenGuanRan",
      chatType: "single",
      senderUserId: "BenGuanRan",
      sessionKey: "agent:dataworks-ops:wecom:direct:benguanran",
      questions,
      cards: builtCards.map(({ questionIndices, card }) => ({
        questionIndices,
        taskId: card.task_id!,
        cardType: card.card_type,
      })),
    });

    const submit = (cardIndex: number, selectedQuestionIndices: number[]) =>
      handleWeComAskUserCardEvent({
        accountId: "default",
        runtime: {},
        body: {
          msgtype: "event",
          from: { userid: "BenGuanRan" },
          event: {
            eventtype: "template_card_event",
            template_card_event: {
              task_id: builtCards[cardIndex].card.task_id,
              event_key: builtCards[cardIndex].card.submit_button?.key,
              selected_items: {
                selected_item: selectedQuestionIndices.map((questionIndex) => ({
                  question_key: `ask_user_form-split_q${questionIndex}`,
                  option_ids: { option_id: ["opt0"] },
                })),
              },
            },
          },
        },
      });

    expect(submit(0, [0, 1, 2])).toEqual({ status: "consumed", reason: "partial_answer" });
    expect(submit(1, [3])).toEqual({
      status: "answered",
      answerText: [
        "用户回答了你的问题（通过企业微信交互卡片）:",
        "- 字段 1: 选项 1A",
        "- 字段 2: 选项 2A",
        "- 字段 3: 选项 3A",
        "- 字段 4: 选项 4A",
      ].join("\n"),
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
          questionIndices: [0],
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
          questionIndices: [0],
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
