import { beforeEach, describe, expect, it } from "vitest";
import { readDismissedDueReminders, saveDueReminderDismissal } from "./due-reminder-dismissals";

describe("due reminder dismissals", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it("reads only dismissed items for the requested account", () => {
    window.sessionStorage.setItem("spendwise:dismissed-due:user-1:bill-1", "true");
    window.sessionStorage.setItem("spendwise:dismissed-due:user-2:bill-2", "true");
    window.sessionStorage.setItem("unrelated-key", "true");

    expect(readDismissedDueReminders("user-1")).toEqual(new Set(["bill-1"]));
  });

  it("persists a dismissal that can be restored in the same session", () => {
    saveDueReminderDismissal("user-1", "bill-1");

    expect(readDismissedDueReminders("user-1")).toEqual(new Set(["bill-1"]));
  });
});
