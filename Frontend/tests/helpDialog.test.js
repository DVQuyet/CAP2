import test from "node:test";
import assert from "node:assert/strict";

import { find, mount, stubModule, translate } from "./helpers.reactHarness.js";

stubModule("shared/hooks/useDialogFocus.js", { default: () => () => {} });
const { default: HelpDialog } = await import("../src/shared/components/HelpDialog.jsx");

test("quick help links to the full user guide", () => {
  const view = mount(() => HelpDialog({ open: true, onClose() {} }));
  const link = find(view.result, (node) => node.type === "a");

  assert.ok(link);
  assert.equal(link.props.href, "https://github.com/DVQuyet/CAP2/blob/main/docs/huong-dan/README.md");
  assert.equal(link.props.children, translate("help.fullGuide"));
  assert.equal(find(view.result, (node) => node.props?.role === "dialog")?.props["aria-modal"], "true");
});


