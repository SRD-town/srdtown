import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/http/app.ts";

/**
 * The organiser console is retired: the dashboard runs everything it did, on
 * `/api/v1`. What is left to hold is that its old addresses land somewhere
 * rather than 404 on a bookmark, and that nothing answers at its old routes.
 */
const app = createApp();

function get(path: string) {
  return app.fetch(new Request(`https://kith.test${path}`, { redirect: "manual" }), env);
}

describe("the console's old page", () => {
  it("sends a bookmark of it to the inbox", async () => {
    for (const path of ["/console", "/console/", "/console/index.html"]) {
      const res = await get(path);
      expect(res.status, path).toBe(302);
      expect(new URL(res.headers.get("location") ?? "", "https://kith.test").pathname, path).toBe("/inbox");
    }
  });

  it("serves the site at the front door, and none of the console", async () => {
    const html = await (await get("/")).text();
    expect(html).toContain('<div id="root">');
    expect(html).not.toContain("/console/console.js");
  });
});

describe("the console's old routes", () => {
  it("answer 404 in the API's own shape", async () => {
    for (const path of ["/api/campaigns", "/api/games", "/api/agenda", "/api/audit", "/api/settings"]) {
      const res = await get(path);
      expect(res.status, path).toBe(404);
      const body = (await res.json()) as { error: { code: string } };
      expect(body.error.code, path).toBe("not_found");
    }
  });

  it("leave /api/v1 answering", async () => {
    expect((await get("/api/v1/session")).status).toBe(200);
  });
});
