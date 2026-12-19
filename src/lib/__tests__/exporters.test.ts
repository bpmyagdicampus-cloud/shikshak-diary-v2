import { describe, it, expect } from "vitest";
import { toHtml, type ExportTable } from "../exporters";

describe("exporters security", () => {
  it("escapes HTML special characters and quotes in toHtml()", () => {
    const table: ExportTable = {
      title: `<script>alert("xss")</script> & 'quote'`,
      campus: `Campus <Test>`,
      meta: [["Key", `<img src=x onerror="alert(1)">`]],
      headers: ["Col 1"],
      rows: [[`<b>value</b> "quoted" 'single'`]],
    };
    const html = toHtml(table);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain('<img src=x onerror="alert(1)">');
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("&quot;xss&quot;");
    expect(html).toContain("&#39;quote&#39;");
  });
});
