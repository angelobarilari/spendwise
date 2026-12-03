function dismissalKeyPrefix(uid: string): string {
  return `spendwise:dismissed-due:${uid}:`;
}

export function readDismissedDueReminders(uid: string): Set<string> {
  const prefix = dismissalKeyPrefix(uid);
  const dismissed = new Set<string>();
  for (let index = 0; index < window.sessionStorage.length; index += 1) {
    const key = window.sessionStorage.key(index);
    if (key?.startsWith(prefix)) dismissed.add(key.slice(prefix.length));
  }
  return dismissed;
}

export function saveDueReminderDismissal(uid: string, transactionId: string): void {
  window.sessionStorage.setItem(`${dismissalKeyPrefix(uid)}${transactionId}`, "true");
}
