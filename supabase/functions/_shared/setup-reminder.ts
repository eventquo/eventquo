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
