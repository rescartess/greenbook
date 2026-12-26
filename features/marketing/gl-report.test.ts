import { describe, expect, it } from "vitest";
import { glReportLine } from "./gl-report";

/** The note browsers send about the home page's black hole goes into the server log: only known facts, kept short. */
describe("gl report", () => {
  it("keeps the known facts and adds the browser", () => {
    const line = glReportLine(JSON.stringify({ way: "copy", glLit: 31.2, lost: false, css: "block visible 1" }), "Safari/605");
    expect(line).toBe('gl-report {"way":"copy","lost":false,"glLit":31.2,"css":"block visible 1","ua":"Safari/605"}');
  });

  it("drops what it does not know, long text and line breaks", () => {
    const line = glReportLine(JSON.stringify({ way: "direct", email: "a@b.c", why: `x\ny${"z".repeat(500)}`, nested: { a: 1 }, t: Number.NaN }), "ua\r\nfake");
    expect(line).not.toContain("email");
    expect(line).not.toContain("nested");
    expect(line).not.toContain("\n");
    expect(line!.length).toBeLessThan(500);
  });

  it("answers nothing for anything that is not a note", () => {
    for (const body of ["", "hello", "[]", "null", JSON.stringify({ glLit: 3 }), "x".repeat(2001)]) expect(glReportLine(body, "ua"), body.slice(0, 20)).toBeNull();
  });
});
