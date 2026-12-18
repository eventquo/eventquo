export interface SetupReminderEligibility {
  email?: string | null;
  emailConfirmedAt?: string | null;
  hasRole: boolean;
  hasOrganization: boolean;
  profileStatus?: string | null;
  hasRecentReminder: boolean;
}

export function shouldSendSetupReminder(user: SetupReminderEligibility): boolean {
  return Boolean(
    user.email &&
    user.emailConfirmedAt &&
    !user.hasRole &&
    !user.hasOrganization &&
    (user.profileStatus || "active") === "active" &&
    !user.hasRecentReminder
  );
}

export interface SetupReminderLogEntry {
  recipient_email?: string | null;
  status?: string | null;
}

export function getRecentReminderEmailsNewestFirst(entries: SetupReminderLogEntry[]): Set<string> {
  const latestStatusByEmail = new Map<string, string>();
  for (const entry of entries) {
    const email = String(entry.recipient_email || "").toLowerCase();
    if (email && !latestStatusByEmail.has(email)) {
      latestStatusByEmail.set(email, entry.status || "");
    }
  }

  return new Set(
    [...latestStatusByEmail]
      .filter(([, status]) => status === "pending" || status === "sent")
      .map(([email]) => email)
  );
}
