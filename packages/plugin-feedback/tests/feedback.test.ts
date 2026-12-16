import { describe, expect, it } from "vitest";
import { createFeedbackController, feedbackCopy, feedbackPayload } from "../src/index.js";

describe("feedback", () => {
  it("sends only an approved route, version, language, and an explicit rating", async () => {
    expect(feedbackCopy("de").question).toBe("War diese Seite hilfreich?");
    expect(feedbackCopy("en").question).toBe("Was this page helpful?");
    expect(() =>
      feedbackPayload({
        route: "/docs?q=secret",
        lang: "de",
        rating: "yes",
        reason: "Mehr Beispiele",
      }),
    ).toThrow(/explicit submit/);
    const posts: unknown[] = [];
    const controller = createFeedbackController({
      lang: "de",
      version: "3.3.3",
      receiver: "http://127.0.0.1:9/feedback",
      transport: {
        async post(_url, payload) {
          posts.push(payload);
        },
      },
    });
    const first = controller.submit({
      route: "/docs/guide?q=secret",
      rating: "no",
      reason: "Code",
      reasonSubmitted: true,
    });
    const second = controller.submit({
      route: "/docs/guide",
      rating: "yes",
      reasonSubmitted: true,
    });
    await first;
    await second;
    expect(posts).toEqual([
      { route: "/docs/guide", version: "3.3.3", lang: "de", rating: "no", reason: "Code" },
    ]);
    controller.correct();
    await controller.submit({ route: "/docs/guide", rating: "yes", reasonSubmitted: true });
    expect(posts).toHaveLength(2);
    await expect(
      createFeedbackController({
        lang: "en",
        receiver: "http://127.0.0.1:9/feedback",
        transport: {
          post: async () => {
            throw new Error("offline");
          },
        },
      }).submit({
        route: "/docs",
        rating: "yes",
        reasonSubmitted: true,
      }),
    ).rejects.toThrow("offline");
  });
});
