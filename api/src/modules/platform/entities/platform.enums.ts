export enum TenantOperatingModel {
  Retail = 'RETAIL',
  Gastro = 'GASTRO',
  B2B = 'B2B',
}

export enum TenantStatus {
  Trial = 'TRIAL',
  Active = 'ACTIVE',
  PastDue = 'PAST_DUE',
  Suspended = 'SUSPENDED',
  Maintenance = 'MAINTENANCE',
  Restoring = 'RESTORING',
}

export enum PlatformUserStatus {
  Active = 'ACTIVE',
  Disabled = 'DISABLED',
}

export enum MembershipRole {
  Owner = 'OWNER',
  Admin = 'ADMIN',
  Supervisor = 'SUPERVISOR',
  Cashier = 'CASHIER',
  Waiter = 'WAITER',
}

export enum MembershipStatus {
  Active = 'ACTIVE',
  Invited = 'INVITED',
  Suspended = 'SUSPENDED',
}

export enum SubscriptionStatus {
  Trial = 'TRIAL',
  Active = 'ACTIVE',
  PastDue = 'PAST_DUE',
  Cancelled = 'CANCELLED',
}

export enum BillingPeriod {
  Monthly = 'MONTHLY',
  Annual = 'ANNUAL',
}
