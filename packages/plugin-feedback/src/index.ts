function clientEntry(): string {
  return new URL("./client.js", import.meta.url).pathname;
}

export type FeedbackRating = "yes" | "no";

export interface FeedbackInput {
  route: string;
  version?: string;
  lang: string;
  rating: FeedbackRating;
  reason?: string;
  reasonSubmitted?: boolean;
}

export interface FeedbackPayload {
  route: string;
  version?: string;
  lang: string;
  rating: FeedbackRating;
  reason?: string;
}

const COPY = {
  en: {
    question: "Was this page helpful?",
    yes: "Yes",
    no: "No",
    reason: "What should we improve?",
    submit: "Send feedback",
    thanks: "Thanks for the feedback.",
    error: "Feedback could not be sent. You can try again.",
    correct: "Change answer",
  },
  de: {
    question: "War diese Seite hilfreich?",
    yes: "Ja",
    no: "Nein",
    reason: "Was sollen wir verbessern?",
    submit: "Feedback senden",
    thanks: "Danke für das Feedback.",
    error: "Das Feedback konnte nicht gesendet werden. Du kannst es erneut versuchen.",
    correct: "Antwort ändern",
  },
} as const;

export function feedbackCopy(lang: string) {
  return lang.toLowerCase().startsWith("de") ? COPY.de : COPY.en;
}

export function feedbackPayload(input: FeedbackInput): FeedbackPayload {
  const route = input.route.split("?")[0]?.split("#")[0] ?? "/";
  if (!route.startsWith("/")) throw new Error("Feedback route must be an approved path.");
  if (input.reason && input.reasonSubmitted !== true) {
    throw new Error("Free text is sent only after an explicit submit.");
  }
  return {
    route,
    version: input.version,
    lang: input.lang,
    rating: input.rating,
    ...(input.reasonSubmitted && input.reason ? { reason: input.reason } : {}),
  };
}

export interface FeedbackTransport {
  post(url: string, payload: FeedbackPayload): Promise<void>;
}

export function createFeedbackController(options: {
  lang: string;
  version?: string;
  receiver?: string;
  issueUrl?: string;
  transport?: FeedbackTransport;
}) {
  let pending = false;
  let sent = false;
  return {
    get pending() {
      return pending;
    },
    get sent() {
      return sent;
    },
    labels: feedbackCopy(options.lang),
    issueUrl: options.issueUrl,
    async submit(input: {
      route: string;
      rating: FeedbackRating;
      reason?: string;
      reasonSubmitted?: boolean;
    }) {
      if (pending) return;
      const payload = feedbackPayload({
        route: input.route,
        version: options.version,
        lang: options.lang,
        rating: input.rating,
        reason: input.reason,
        reasonSubmitted: input.reasonSubmitted,
      });
      if (!options.receiver) {
        sent = true;
        return payload;
      }
      pending = true;
      try {
        await options.transport?.post(options.receiver, payload);
        sent = true;
        return payload;
      } finally {
        pending = false;
      }
    },
    correct() {
      sent = false;
      pending = false;
    },
  };
}

export function feedbackPlugin(
  options: { lang?: string; version?: string; receiver?: string; issueUrl?: string } = {},
) {
  return {
    name: "preactpress:feedback",
    cacheKey: JSON.stringify(options),
    client: clientEntry(),
    extendHead() {
      return [
        [
          "script",
          { id: "pp-feedback", type: "application/json" },
          JSON.stringify({
            version: options.version,
            receiver: options.receiver,
            issueUrl: options.issueUrl,
          }),
        ],
      ] as Array<[string, Record<string, string>, string]>;
    },
  };
}
