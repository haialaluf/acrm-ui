type NullableId = string | null | undefined;

export const queryKeys = {
  agents: {
    all: (orgId: NullableId) => [orgId, "agents"] as const,
    detail: (orgId: NullableId, id: NullableId) =>
      [orgId, "agents", id] as const,
    current: (orgId: NullableId) => [orgId, "agents", "current"] as const,
    invitations: () => ["invitations"] as const,
  },
  apiKeys: {
    all: (orgId: NullableId) => [orgId, "api_keys"] as const,
    detail: (orgId: NullableId, id: NullableId) =>
      [orgId, "api_keys", id] as const,
  },
  contacts: {
    all: (orgId: NullableId) => [orgId, "contacts"] as const,
    archived: (orgId: NullableId) =>
      [orgId, "contacts", "archived-list"] as const,
    detail: (orgId: NullableId, id: NullableId) =>
      [orgId, "contacts", id] as const,
    byAddress: (orgId: NullableId, address: NullableId) =>
      [orgId, "contacts_addresses", address, "contact"] as const,
    addresses: (orgId: NullableId, contactId: NullableId) =>
      [orgId, "contacts", contactId, "addresses"] as const,
    addressDetail: (orgId: NullableId, address: NullableId) =>
      [orgId, "contacts_addresses", address] as const,
    /** Every Instagram address the org knows, for the "Add Instagram" picker. */
    instagramAddresses: (orgId: NullableId) =>
      [orgId, "contacts_addresses", "instagram"] as const,
    /** Last received / sent timestamps for one contact, keyed by its (sorted)
     *  addresses - see `useContactActivity`. */
    activity: (orgId: NullableId, addresses: string[]) =>
      [orgId, "contacts", "activity", addresses] as const,
    activityByAddress: (orgId: NullableId) =>
      [orgId, "contacts", "activity_by_address"] as const,
    /** Server-resolved recency-filter sets, keyed by the four since-thresholds
     *  (ms epoch or null) - see `useContactActivityMatch`. */
    activityMatch: (
      orgId: NullableId,
      recvSince: number | null,
      notRecvSince: number | null,
      sentSince: number | null,
      notSentSince: number | null,
    ) =>
      [
        orgId,
        "contacts",
        "activity_match",
        recvSince,
        notRecvSince,
        sentSince,
        notSentSince,
      ] as const,
    notes: (orgId: NullableId, contactId: NullableId) =>
      [orgId, "contacts", contactId, "notes"] as const,
    files: (orgId: NullableId, contactId: NullableId) =>
      [orgId, "contacts", contactId, "files"] as const,
    caseSummary: (orgId: NullableId, contactId: NullableId) =>
      [orgId, "contacts", contactId, "case-summary"] as const,
    askChats: (orgId: NullableId, contactId: NullableId, reportId?: string) =>
      [
        orgId,
        "contacts",
        contactId,
        "ask-chats",
        reportId ?? "patient",
      ] as const,
    chatFiles: (
      orgId: NullableId,
      contactId: NullableId,
      conversationIds: string[],
    ) => [orgId, "contacts", contactId, "chat-files", conversationIds] as const,
    /** The `leads` row a contact came from, when a form produced it. */
    lead: (orgId: NullableId, contactId: NullableId) =>
      [orgId, "contacts", contactId, "lead"] as const,
    leadHistory: (orgId: NullableId, contactId: NullableId) =>
      [orgId, "contacts", contactId, "lead", "history"] as const,
    /** Appointments booked against one contact, for its activity tab. */
    appointments: (orgId: NullableId, contactId: NullableId) =>
      [orgId, "contacts", contactId, "appointments"] as const,
    /** Threads belonging to one contact, resolved through its addresses -
     *  which are part of the key, since they are what the query filters on. */
    conversations: (
      orgId: NullableId,
      contactId: NullableId,
      addresses: string[],
    ) => [orgId, "contacts", contactId, "conversations", addresses] as const,
  },
  calls: {
    /** The number browser calls show, when calling is turned on. */
    line: (orgId: NullableId) => [orgId, "voice_line"] as const,
    all: (orgId: NullableId) => [orgId, "calls"] as const,
    recent: (orgId: NullableId) => [orgId, "calls", "recent"] as const,
    contact: (orgId: NullableId, contactId: NullableId) =>
      [orgId, "calls", "contact", contactId] as const,
  },
  agentCalls: {
    /** The voice agent that makes calls, when this workspace has one. */
    agent: (orgId: NullableId) => [orgId, "voice_agent"] as const,
    settings: () => ["agent_calls", "settings"] as const,
    all: (orgId: NullableId) => [orgId, "agent_calls"] as const,
    batches: (orgId: NullableId) => [orgId, "agent_calls", "batches"] as const,
    batch: (orgId: NullableId, batchId: NullableId) =>
      [orgId, "agent_calls", "batches", batchId] as const,
    contact: (orgId: NullableId, contactId: NullableId) =>
      [orgId, "agent_calls", "contact", contactId] as const,
    /** Who asked not to be called, and who already has a callback. */
    notes: (orgId: NullableId) => [orgId, "agent_calls", "notes"] as const,
  },
  conversations: {
    /** Paginated sidebar list; every server-side filter is part of the key. */
    page: (orgId: NullableId, filter: string, search: string, tags: string[]) =>
      [orgId, "conversations", "page", filter, search, tags] as const,
    /** Conversation rows of a thread, resolved from its key on a deep link. */
    thread: (orgId: NullableId, threadKey: NullableId) =>
      [orgId, "conversations", "thread", threadKey] as const,
    /** Paginated history of one thread. */
    messages: (orgId: NullableId, threadKey: NullableId) =>
      [orgId, "conversations", "thread", threadKey, "messages"] as const,
  },
  organizations: {
    all: () => ["organizations"] as const,
    detail: (id: NullableId) => ["organizations", id] as const,
    addresses: (orgId: NullableId) =>
      [orgId, "organizations_addresses"] as const,
    addressDetail: (orgId: NullableId, address: NullableId) =>
      [orgId, "organizations_addresses", address] as const,
    messagingLimit: (orgId: NullableId, address: NullableId) =>
      [orgId, "organizations_addresses", address, "messaging_limit"] as const,
    credentials: (orgId: NullableId, address: NullableId) =>
      [orgId, "organizations_addresses", address, "credentials"] as const,
    spend: (orgId: NullableId, address: NullableId, days: number) =>
      [orgId, "organizations_addresses", address, "spend", days] as const,
  },
  apiLeads: {
    /** Recent leads posted to the public intake endpoint, newest first. */
    recent: (orgId: NullableId) => [orgId, "leads", "api"] as const,
  },
  leads: {
    all: (orgId: NullableId) => [orgId, "leads"] as const,
    pipeline: (orgId: NullableId) => [orgId, "leads", "pipeline"] as const,
    dueToday: (orgId: NullableId, since: string) =>
      [orgId, "leads", "due_today", since] as const,
    submissions: (orgId: NullableId, leadId: NullableId) =>
      [orgId, "leads", leadId, "submissions"] as const,
    exists: (orgId: NullableId) => [orgId, "leads", "exists"] as const,
    flow: (orgId: NullableId) => [orgId, "lead_flow"] as const,
  },
  dashboard: {
    all: (orgId: NullableId) => [orgId, "dashboard"] as const,
    /** One number or breakdown. Blocks that ask for the same one share it. */
    part: (orgId: NullableId, days: number, timezone: string, query: object) =>
      [orgId, "dashboard", days, timezone, query] as const,
    /** The questions recent leads answered in a form. */
    questions: (orgId: NullableId) => [orgId, "form_questions"] as const,
  },
  emailTemplates: {
    /** List for the org - summaries only, without the project/html payloads. */
    all: (orgId: NullableId) => [orgId, "email_templates"] as const,
    /** One template with its builder project, for the editor. */
    detail: (orgId: NullableId, id: NullableId) =>
      [orgId, "email_templates", id] as const,
  },
  media: {
    /** Listing of the org's `media` bucket, optionally narrowed to one mime
     *  family (`"image/"` for the email builder's picker). */
    all: (orgId: NullableId, mimePrefix?: string) =>
      [orgId, "media", mimePrefix ?? "all"] as const,
  },
  webhooks: {
    all: (orgId: NullableId) => [orgId, "webhooks"] as const,
    detail: (orgId: NullableId, id: NullableId) =>
      [orgId, "webhooks", id] as const,
  },
  calendars: {
    all: (orgId: NullableId) => [orgId, "calendars"] as const,
    detail: (orgId: NullableId, id: NullableId) =>
      [orgId, "calendars", id] as const,
    /** Phones/CalDAV clients connected to one calendar. */
    devices: (orgId: NullableId, calendarId: NullableId) =>
      [orgId, "calendars", calendarId, "devices"] as const,
  },
  broadcasts: {
    /** One row per batch (list_broadcast_batches). */
    batches: (orgId: NullableId) => [orgId, "broadcasts", "batches"] as const,
    /** Recipient list of one batch (broadcast_batch_messages). */
    batchMessages: (
      orgId: NullableId,
      createdAt: NullableId,
      scheduledDate: NullableId,
    ) =>
      [
        orgId,
        "broadcasts",
        "batches",
        createdAt,
        scheduledDate,
        "messages",
      ] as const,
  },
  sessionReports: {
    org: (orgId: NullableId) => [orgId, "session-reports"] as const,
    labels: (orgId: NullableId) =>
      [orgId, "session-reports", "labels"] as const,
    contact: (orgId: NullableId, contactId: NullableId) =>
      [orgId, "session-reports", "contact", contactId] as const,
    contents: (orgId: NullableId, contactId: NullableId) =>
      [orgId, "session-reports", "contents", contactId] as const,
    detail: (orgId: NullableId, reportId: NullableId) =>
      [orgId, "session-reports", "detail", reportId] as const,
  },
  sessionRecordings: {
    all: (orgId: NullableId) => [orgId, "session-recordings"] as const,
    org: (orgId: NullableId) => [orgId, "session-recordings", "org"] as const,
    contact: (orgId: NullableId, contactId: NullableId) =>
      [orgId, "session-recordings", "contact", contactId] as const,
  },
  reportTemplates: {
    all: (orgId: NullableId) => [orgId, "report-templates"] as const,
  },
  appointments: {
    org: (orgId: NullableId) => [orgId, "appointments"] as const,
    all: (orgId: NullableId, calendarId: NullableId) =>
      [orgId, "appointments", calendarId] as const,
    busy: (orgId: NullableId, from: string, to: string) =>
      [orgId, "appointments", "busy", from, to] as const,
    upcoming: (orgId: NullableId) =>
      [orgId, "appointments", "upcoming"] as const,
    byContact: (orgId: NullableId) =>
      [orgId, "appointments", "by-contact"] as const,
  },
  messageTemplates: {
    /** Every approved WhatsApp template in the org, from the local mirror -
     *  unlike useTemplates, which fetches one number's list live from Graph. */
    approved: (orgId: NullableId) =>
      [orgId, "message_templates", "approved"] as const,
  },
  automations: {
    all: (orgId: NullableId) => [orgId, "automations"] as const,
    detail: (orgId: NullableId, id: NullableId) =>
      [orgId, "automations", id] as const,
    /** Entered/completed per automation over 30d (automation_stats). */
    stats: (orgId: NullableId) => [orgId, "automations", "stats"] as const,
    /** Per-step counters for one automation's canvas (automation_step_stats). */
    stepStats: (orgId: NullableId, id: NullableId) =>
      [orgId, "automations", id, "step_stats"] as const,
  },
  onboardingTokens: {
    all: (orgId: NullableId, service: string) =>
      [orgId, "onboarding_tokens", service] as const,
  },
  whatsappHealth: {
    all: (orgId: NullableId) => [orgId, "whatsapp_health"] as const,
    /** Poll + webhook snapshots for one number, newest first. */
    snapshots: (orgId: NullableId, address: NullableId) =>
      [orgId, "whatsapp_health", "snapshots", address] as const,
    /** What Meta says right now (whatsapp-management/health-live), never stored. */
    live: (orgId: NullableId, address: NullableId) =>
      [orgId, "whatsapp_health", "live", address] as const,
    /** Per-day sending behaviour for every number (whatsapp_daily_metrics). */
    metrics: (orgId: NullableId, days: number) =>
      [orgId, "whatsapp_health", "metrics", days] as const,
    /** The `message_templates` mirror, not the live Graph fetch in useTemplates. */
    templates: (orgId: NullableId, address: NullableId) =>
      [orgId, "whatsapp_health", "templates", address] as const,
    /** Meta health events from `logs`. */
    events: (orgId: NullableId, address: NullableId) =>
      [orgId, "whatsapp_health", "events", address] as const,
    /** Send counts per template (whatsapp_template_sends). */
    templateSends: (orgId: NullableId, days: number) =>
      [orgId, "whatsapp_health", "template_sends", days] as const,
  },
  emailHealth: {
    all: (orgId: NullableId) => [orgId, "email_health"] as const,
    /** Poll + webhook snapshots for one sending domain, newest first. */
    snapshots: (orgId: NullableId, address: NullableId) =>
      [orgId, "email_health", "snapshots", address] as const,
    /** Per-day deliverability for every domain (email_daily_metrics). */
    metrics: (orgId: NullableId, days: number) =>
      [orgId, "email_health", "metrics", days] as const,
    /** Bounce/complaint/poll events from `logs`. */
    events: (orgId: NullableId, address: NullableId) =>
      [orgId, "email_health", "events", address] as const,
    /** Addresses this org may no longer email. Under `contacts_addresses`, so
     *  whatever changes an address also refreshes this. */
    suppressed: (orgId: NullableId, limit: number) =>
      [orgId, "contacts_addresses", "suppressed", limit] as const,
  },
  billing: {
    products: () => ["billing", "products"] as const,
    usage: (orgId: NullableId, interval: string) =>
      [orgId, "billing", "usage", interval] as const,
    usageHistory: (orgId: NullableId, interval: string) =>
      [orgId, "billing", "usage_history", interval] as const,
    grants: (orgId: NullableId) => [orgId, "billing", "grants"] as const,
    subscription: (orgId: NullableId) =>
      [orgId, "billing", "subscription"] as const,
    tierLimits: (orgId: NullableId) =>
      [orgId, "billing", "tier_limits"] as const,
    planProducts: (orgId: NullableId) =>
      [orgId, "billing", "plan_products"] as const,
  },
  clinicUsage: {
    /** ai_usage_summary for the month starting at `month` (YYYY-MM-01). */
    month: (orgId: NullableId, month: string) =>
      [orgId, "clinic_usage", month] as const,
    /** Status of the reports drafted from that month's recordings. */
    reports: (orgId: NullableId, month: string) =>
      [orgId, "clinic_usage", "reports", month] as const,
  },
};
