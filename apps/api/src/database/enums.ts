const values = <const T extends string[]>(...v: T) => Object.fromEntries(v.map((x) => [x, x])) as { [K in T[number]]: K };

export const SubscriptionTier = values('FREE', 'PREMIUM');
export const ChamberRole = values('PARTNER', 'ASSOCIATE', 'CLERK');
export const WorkspaceType = values('PERSONAL', 'CHAMBER');
export const HearingStatus = values('SCHEDULED', 'HEARD', 'ADJOURNED', 'CANCELLED');
/** Declaration order is the cause-list sort order (MySQL sorts ENUMs by position). */
export const HearingSession = values('UNSPECIFIED', 'MORNING', 'AFTERNOON');
export const AuditAction = values('CREATE', 'UPDATE', 'DELETE', 'REASSIGN');

export type SubscriptionTier = keyof typeof SubscriptionTier;
export type ChamberRole = keyof typeof ChamberRole;
export type WorkspaceType = keyof typeof WorkspaceType;
export type HearingStatus = keyof typeof HearingStatus;
export type HearingSession = keyof typeof HearingSession;
export type AuditAction = keyof typeof AuditAction;
