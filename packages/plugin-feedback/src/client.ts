import { createFeedbackController, feedbackCopy, type FeedbackRating } from "./index.js";

function readOptions(): { version?: string; receiver?: string; issueUrl?: string } {
  const node = document.getElementById("pp-feedback");
  if (!node?.textContent) return {};
  return JSON.parse(node.textContent) as { version?: string; receiver?: string; issueUrl?: string };
}

export function enhanceContent(): void {
  const article = document.querySelector("article");
  if (!article || article.querySelector("[data-pp-feedback]")) return;
  const options = readOptions();
  const lang = document.documentElement.lang || "en";
  const copy = feedbackCopy(lang);
  const controller = createFeedbackController({
    lang,
    version: options.version,
    receiver: options.receiver,
    issueUrl: options.issueUrl,
    transport: {
      async post(url, payload) {
        const response = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!response.ok) throw new Error(copy.error);
      },
    },
  });
  const root = document.createElement("form");
  root.dataset.ppFeedback = "true";
  root.setAttribute("aria-label", copy.question);
  const status = document.createElement("p");
  status.tabIndex = -1;
  status.hidden = true;
  const question = document.createElement("p");
  question.id = "pp-feedback-question";
  question.textContent = copy.question;
  const yes = button(copy.yes, "yes");
  const no = button(copy.no, "no");
  const reason = document.createElement("textarea");
  reason.hidden = true;
  reason.setAttribute("aria-label", copy.reason);
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.hidden = true;
  submit.textContent = copy.submit;
  const correct = document.createElement("button");
  correct.type = "button";
  correct.hidden = true;
  correct.textContent = copy.correct;
  root.append(question, yes, no, reason, submit, status, correct);
  if (options.issueUrl) {
    const link = document.createElement("a");
    link.href = options.issueUrl;
    link.textContent = copy.submit;
    root.append(link);
  }
  article.append(root);

  function button(text: string, rating: FeedbackRating): HTMLButtonElement {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = text;
    element.setAttribute("aria-describedby", "pp-feedback-question");
    element.addEventListener("click", () => {
      reason.hidden = false;
      submit.hidden = false;
      root.dataset.rating = rating;
    });
    return element;
  }

  correct.addEventListener("click", () => {
    controller.correct();
    status.hidden = true;
    status.textContent = "";
    correct.hidden = true;
    yes.disabled = false;
    no.disabled = false;
  });

  root.addEventListener("submit", (event) => {
    event.preventDefault();
    if (controller.pending) return;
    const rating = root.dataset.rating === "no" ? "no" : "yes";
    void controller
      .submit({
        route: location.pathname,
        rating,
        reason: reason.value,
        reasonSubmitted: true,
      })
      .then(() => {
        status.hidden = false;
        status.textContent = copy.thanks;
        correct.hidden = false;
        status.focus();
      })
      .catch(() => {
        status.hidden = false;
        status.textContent = copy.error;
        status.focus();
      });
  });
}
