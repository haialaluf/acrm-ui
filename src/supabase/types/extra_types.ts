//===================================
// Mirrored from open-bsp-api/.../_shared/types/extra_types.ts
//
// To re-sync: paste the API file over this one, then re-apply each line tagged
// `// @ui-divergence` below (run `scripts/check-type-sync.sh` to list them).
// Pure UI-only additions (no API counterpart) live in ./ui_types.ts.
//===================================

// @ui-divergence: no DatabaseGenerated import - the API imports it for the
// HumanAgentExtra role enum, which the UI inlines instead.
import type { Dashboard } from "./dashboard_types";
import type { LeadFlow } from "./lead_types";

export type Memory = {
  [key: string]: string | undefined | Memory;
};

/**
 * Whether incoming files are machine-read before the agent sees them, and in
 * what language their audio is expected to arrive.
 *
 * Two fields, and deliberately no third: the model is pinned platform-wide
 * (`DEFAULT_TRANSCRIPTION_MODEL`) and there is no per-organization API key, so
 * every call bills the organization's AI credits.
 */
export type TranscriptionConfig = {
  mode?: "active" | "inactive";
  // ISO-639-1 primary language of this organization's clients, e.g. "he", "es".
  // A hint for AUDIO only: the prompt tells the model a voice note is most
  // likely this language OR English and to transcribe in whichever it hears.
  // Unset means no hint. The picker offers only the languages the CRM itself
  // ships translations for (SUPPORTED_LANGUAGES in stores/uiSlice).
  language?: string;
};

// Company-wide facts, entered ONCE per organization, shared by all its agents.
export type BusinessProfile = {
  business_name?: string; // defaults from organization.name in the UI
  description?: string;
  services?: string; // freeform multiline ("Corte 30min $20 …")
  // When the business itself is open - NOT a calendar. Nothing is booked
  // against these and no free-slot maths reads them; they exist so the agent
  // can answer "are you open on Saturday?" instead of guessing. A calendar's
  // own `working_hours` stays the authority for scheduling, and the two are
  // free to differ (a shop open daily may take appointments Tue–Thu only).
  //
  // Same shape as `calendars.working_hours` so the CRM reuses one editor.
  // Closed days arrive as an explicit `[]` rather than a missing key: this
  // lives under `organizations.extra`, which the `merge_update` trigger deep-
  // merges, and a dropped key would leave yesterday's hours in place forever
  // (see `expandClosedDays` in utils/calendar).
  working_hours?: CalendarWorkingHours;
  // The clock `working_hours` is written in, mirroring the split a calendar
  // makes between `extra.region` and its `timezone` column: `region` is the ISO
  // country the CRM's picker shows, `timezone` the IANA id everything else
  // reads. Both absent on organizations that predate the picker - the hours
  // still render, the agent is simply told it cannot place them on a clock.
  region?: string; // ISO 3166 alpha-2, e.g. "IL"
  timezone?: string; // IANA id, e.g. "Asia/Jerusalem"
  // Who picks up a handed-off conversation, named to the client. Read only by
  // the API's `renderHandoff`, never by `renderBusinessProfile`: it says nothing
  // about what the business DOES, and counting it in `hasBusinessProfile` would
  // open a `# Business` section for an organization with nothing else filled in.
  //
  // Leave it unset for anything with a rota or a shared inbox. The platform's
  // default is deliberately vague because it is usually the truth - naming one
  // person on a queue that five people watch is a worse promise than naming
  // nobody. Set it where a client really does always hear back from the same
  // person, which for a studio, a clinic or a one-owner shop is most of them.
  contact_name?: string;
};

export const NO_DEFAULT_AGENT = "none";

export type OrganizationExtra = {
  response_delay_seconds?: number;
  welcome_message?: string;
  authorized_contacts_only?: boolean;
  // Who contacts are assigned to until someone picks (`contacts.assigned_to`):
  // an AI agent, a team member, or NO_DEFAULT_AGENT. Unset is the oldest active
  // AI agent.
  default_agent_id?: string;
  transcription?: TranscriptionConfig;
  error_messages_direction?: "internal" | "outgoing";
  business_profile?: BusinessProfile;
  workspace_type?: WorkspaceType;
  people_term?: PeopleTerm;
  currency?: Currency;
  data_region?: DataRegion;
  // Where Ask AI answers are worked out; chosen by the owner. Absent = "eu".
  ask_ai_location?: AskAiLocation;
  // How far Patient AI and session reports go into clinical judgment; only a
  // super_admin can change it. Absent = "strict". See clinical_rules.ts.
  clinical_suggestions?: ClinicalSuggestions;
  lead_flow?: LeadFlow;
  // Written by save_dashboard. Today there is one, `main`.
  dashboards?: Dashboard[];
  // The app's colors for everyone in the organization. Absent = "classic".
  theme?: AppTheme;
};

export type AppTheme = "classic" | "bold";

export type DataRegion = "il" | "se";
export type AskAiLocation = "stockholm" | "eu";
export type ClinicalSuggestions = "strict" | "current" | "open";
export type WorkspaceType = "company" | "therapy";
export type PeopleTerm = "patients" | "clients";
export type Currency = "ILS" | "SEK" | "EUR" | "USD";

export type WhatsAppOrganizationAddressExtra = {
  waba_id?: string;
  business_id?: string;
  phone_number?: string;
  verified_name?: string;
  flow_type?: "only_waba" | "new_phone_number" | "existing_phone_number";
  // Which Embedded Signup variant the client was sent through (see
  // SignupPayload in whatsapp-management/embedded_signup.ts). Kept alongside
  // `flow_type` because a failed onboarding is usually a mismatch between what
  // the client picked and what their number actually is.
  signup_mode?: "coexistence" | "cloud_api" | null;
  // @ui-divergence: registration_pin, access_token and verify_token omitted.
  // They are server-only (organizations_addresses_secrets); admins and owners
  // read the tokens through useWhatsAppCredentials.
  // Coexistence only: set when the 24h contact/message-history import did not
  // run. The remedy is client-side (disconnect in the app, re-run the link), so
  // the integration page surfaces this.
  history_sync_failed?: string | null;
  history_sync_failed_parts?: string[] | null;
  callback_url?: string | null;
};

export type InstagramOrganizationAddressExtra = {
  ig_user_id?: string;
  username?: string;
  name?: string;
  profile_picture_url?: string;
  // @ui-divergence: access_token omitted; it is server-only.
  token_expires_at?: string; // ISO; when the long-lived token expires
  token_refreshed_at?: string; // ISO; last successful refresh (or initial issue)
  scopes?: string[]; // granted permissions
  needs_reauth?: string; // ISO; set when a refresh failed and re-login is required
};

export type FacebookOrganizationAddressExtra = {
  page_id?: string;
  page_name?: string;
  // App-scoped id of the user who connected the Page. Stored so Meta's data
  // deletion callback - which identifies a user, never a Page - has something
  // to match on.
  fb_user_id?: string;
  // @ui-divergence: access_token and user_access_token omitted; they are
  // server-only.
  user_token_expires_at?: string; // ISO; ~60 days from issue
  scopes?: string[]; // granted permissions
  leadgen_subscribed_at?: string; // ISO; last successful /subscribed_apps POST
  // ISO; set when the Page was subscribed to Messenger webhooks, which needs
  // `pages_messaging`. Absent on Pages connected for leads only.
  messaging_subscribed_at?: string;
  // ISO; the created_time of the newest lead we have imported for this Page.
  // The reconciliation cron pages forward from here.
  leads_synced_through?: string;
  needs_reauth?: string; // ISO; set when a Graph call rejected the token
};

// One row of the DNS table we show the customer after they connect a domain.
// Precomputed server-side at connect time rather than derived in the UI: the
// DKIM host/value suffixes and the MAIL FROM MX target are SES/region facts, and
// keeping them out of the frontend means a region change is a backend concern.
// `name` and `value` are what the customer literally pastes into their DNS
// provider, already fully qualified.
export type EmailDnsRecord = {
  type: "CNAME" | "MX" | "TXT";
  name: string; // e.g. "abc123._domainkey.acme.com"
  value: string; // e.g. "abc123.dkim.amazonses.com"
  priority?: number; // MX only
  purpose: "dkim" | "mail_from_mx" | "mail_from_spf" | "dmarc" | "inbound_mx";
  // DKIM and MAIL FROM records are required to verify and send. The DMARC record
  // is a suggestion - the UI renders it separately, because replacing a domain's
  // existing _dmarc record with our permissive default would weaken it.
  required: boolean;
};

// What our own resolver saw for one of those records, refreshed on every check
// (see `email-management/lookup.ts` in acrm-api). Advisory: SES verifies against
// its own resolvers, so `found` is not "verified" and - importantly - `unknown`
// (our lookup failed) is not "missing".
export type EmailDnsCheck = {
  type: EmailDnsRecord["type"];
  name: string; // matches EmailDnsRecord.name; how the UI pairs the two
  purpose: EmailDnsRecord["purpose"];
  state:
    | "found" // published and matching
    | "missing" // nothing of this type at this name
    | "mismatch" // something else is there - typo, proxy, another provider
    | "unknown"; // the lookup itself failed; say nothing rather than accuse
  // Only on `mismatch`, so the customer can see what to correct without
  // leaving the page.
  found?: string[];
};

// A domain connected to our SES account, for sending and (once its
// `reply.<domain>` MX is published) receiving.
export type EmailOrganizationAddressExtra = {
  domain?: string; // mirrors `address`; present so the union stays self-describing
  region?: string; // SES region the identity/tenant live in
  // Each organization gets its own SES tenant so bounce/complaint reputation is
  // isolated per customer. Sending requires every referenced resource (identity
  // AND configuration set) to be associated with the tenant.
  ses_tenant_name?: string; // "org-<uuid, dashes stripped>"
  ses_tenant_id?: string;
  ses_tenant_arn?: string;
  ses_identity_arn?: string;
  configuration_set?: string;
  dkim_tokens?: string[];
  dns_records?: EmailDnsRecord[];
  // Paired to `dns_records` by name+type. Rewritten wholesale on every check.
  dns_check?: EmailDnsCheck[];
  dns_checked_at?: string; // ISO; when dns_check was last resolved
  mail_from_domain?: string; // "mail.acme.com"
  // Mirrors SES GetEmailIdentity. `verification_status` is the identity as a
  // whole; the DKIM and MAIL FROM statuses are surfaced separately because a
  // domain can be verified and sending while its MAIL FROM MX is still
  // propagating.
  verification_status?:
    | "PENDING"
    | "SUCCESS"
    | "FAILED"
    | "TEMPORARY_FAILURE"
    | "NOT_STARTED";
  dkim_status?: string;
  mail_from_status?: string;
  verification_error?: string; // VerificationInfo.ErrorType
  verified_at?: string; // ISO
  last_checked_at?: string; // ISO; advanced by the verify-poll cron
  // The sender a future send path defaults to. Set by the customer after the
  // domain verifies; must be an address at `domain`.
  default_from_address?: string;
  default_from_name?: string;
  // Receiving, either way the contact's reply reaches us (no Reply-To is ever
  // set, so it always goes to the From address first):
  //  - the domain's own MX points at SES (a domain with no other mailbox):
  //    `inbound_mx_ready_at` while it does;
  //  - the domain's existing mailbox auto-forwards to `inbound_forward_address`
  //    (on FORWARD_DOMAIN): `inbound_forward_seen_at` once mail has arrived.
  inbound_mx_ready_at?: string | null;
  inbound_forward_address?: string;
  inbound_forward_seen_at?: string;
};

// The public lead-intake connection (service = 'api', address = 'api').
//
// Deliberately almost empty, and deliberately holds NO statistics - no counter,
// no `last_lead_at`. Every write to organizations_addresses fires
// `z_notify_webhook_organizations_addresses`, so touching this row on each
// accepted lead would fan a webhook out to the organization on the wrong entity,
// once per POST. The integration page derives "last received" from `leads`
// (source = 'api') instead, which costs one indexed read and no writes.
//
// The credential is not here either: callers authenticate with an `api_keys`
// row, and this row is only the on/off switch - read via its `status` column,
// not via `extra`.
export type ApiOrganizationAddressExtra = {
  // Display label, for a future world where an org runs more than one intake
  // endpoint. The address is a constant today, so this is cosmetic.
  name?: string;
};

// Union - the column accepts any of these shapes; consumers narrow via the
// row's `service` column (or via a cast at service-specific read sites).
export type OrganizationAddressExtra =
  | WhatsAppOrganizationAddressExtra
  | InstagramOrganizationAddressExtra
  | FacebookOrganizationAddressExtra
  | EmailOrganizationAddressExtra
  | ApiOrganizationAddressExtra;

export type ConversationExtra = {
  // Email only: the thread's subject, which every reply reuses as `Re: …`.
  subject?: string;
  memory?: Memory;
  paused?: string | null;
  archived?: string | null;
  pinned?: string | null;
  // NO_DEFAULT_AGENT when the AI is switched off in this chat. An agent id only
  // in an in-app (`local`) chat; everywhere else the agent is the contact's.
  default_agent_id?: string | null;
  handoff?: {
    at: string;
    reason: string;
    agent_id: string;
  } | null;
  draft?: {
    text: string;
    origin: string;
    timestamp: string;
  } | null;
};

// Form answers moved to leads.pipeline.answers (see LeadPipeline).
export type ContactExtra = {
  date_of_birth?: string;
  emergency_contact?: string;
  session_price?: number | null;
  city?: string | null;
  street?: string | null;
};

export type WhatsAppContactAddressExtra = {
  name?: string;
  username?: string;
  phone_number?: string;
  bsuid?: string;
  address_type?: "phone" | "bsuid";
  synced?: {
    // if the contact address was synced from WhatsApp
    name: string;
    action: "add" | "remove";
  };
  replaces_address?: string;
  replaced_by_address?: string;
};

export type FacebookMessengerContactAddressExtra = {
  name?: string;
  profile_picture_url?: string;
  name_fetched_at?: string;
  name_failed_at?: string;
  replaces_address?: string;
  replaced_by_address?: string;
};

export type InstagramContactAddressExtra = {
  name?: string;
  username?: string;
  biography?: string;
  profile_picture_url?: string;
  name_fetched_at?: string;
  name_failed_at?: string;
  replaces_address?: string;
  replaced_by_address?: string;
};

/**
 * Why an email address may no longer be mailed.
 *
 * Written by three SQL functions in 04-10_unsubscribe.sql, each stamping its
 * own `source`:
 *   'unsubscribe_link' - apply_unsubscribe; the recipient clicked the footer
 *                        link. Carries `link_id`, and `undone_at` if they used
 *                        the 24h undo.
 *   'ses_feedback'     - apply_email_suppression; SES reported a hard bounce or
 *                        a spam complaint. `reason` is `hard_bounce:<subtype>`
 *                        or `complaint:<feedbackType>`.
 * and by the email-management un-suppress route, which stamps `restored_at`
 * when an owner deliberately puts an address back. The history is kept rather
 * than cleared on restore: that an operator overrode a spam complaint is worth
 * being able to see afterwards.
 */
export type EmailContactAddressExtra = {
  name?: string; // display name from the From header of their mail
  opt_out?: {
    source?: "unsubscribe_link" | "ses_feedback";
    reason?: string;
    at?: string;
    link_id?: string;
    undone_at?: string;
    restored_at?: string;
    restored_from_ses?: boolean;
  };
};

// Union - the column accepts any of these shapes; consumers narrow via the
// row's `service` column (or via the per-service Row/Insert aliases below).
export type ContactAddressExtra =
  | WhatsAppContactAddressExtra
  | InstagramContactAddressExtra
  | FacebookMessengerContactAddressExtra
  | EmailContactAddressExtra;

// Function tools have a JSON input (data part).
export type LocalFunctionToolConfig = {
  provider: "local";
  type: "function";
  name: string;
};

// Custom tools have a free-grammar input (text part).
export type LocalCustomToolConfig = {
  provider: "local";
  type: "custom";
  name: string;
};

export type LocalSimpleToolConfig =
  | LocalFunctionToolConfig
  | LocalCustomToolConfig;

export type LocalMCPToolConfig = {
  provider: "local";
  type: "mcp";
  label: string; // server label
  config: {
    url: string;
    product?: "calendar" | "sheets" | "acrm";
    headers?: Record<string, string>;
    allowed_tools?: string[];
    files?: string[];
    email?: string;
  };
};

export type ToolConfig = LocalSimpleToolConfig | LocalMCPToolConfig;

//===================================
// Skills
//===================================

export type SkillConfigValue = string | number | boolean | string[];

// Auth material from a guided flow. Open-keyed so a future CalDAV connection
// (server url + username + password) fits without a type migration.
export type SkillConnection = { [key: string]: string | undefined };
// today: { token, email, url } for google_oauth / { token } for acrm_api_key

export type SkillInstance = {
  id: string; // registry id, e.g. "meeting_scheduling"
  config?: Record<string, SkillConfigValue>;
  connections?: Record<string, SkillConnection>; // keyed by configSpec field key
  // Model the nested skill runner uses. Undefined => DEFAULT_SKILL_MODEL, so
  // instances track the platform default instead of freezing today's value.
  model?: string;
};

// Per-agent identity - what makes the leads agent differ from the support agent.
export type AgentPersona = {
  goal?: string; // "Contactar nuevos leads y calificarlos…"
  tone?: string;
  escalation_policy?: string;
};

export type HumanAgentExtra = {
  // @ui-divergence: role enum inlined (API: DatabaseGenerated[...]["Enums"]["role"]).
  role: "member" | "admin" | "owner" | "super_admin";
  invitation?: {
    organization_name: string;
    email: string;
    status: "pending" | "accepted" | "rejected";
  };
};

// HumanAgentExtraInsert / HumanAgentExtraUpdate moved to ./ui_types.ts (UI-only).

/**
 * One question the business is asked often, and the answer it wants given.
 *
 * Structured rows rather than a paragraph inside `instructions`, for two
 * reasons the free-text field cannot serve. The company edits one answer
 * without retyping a wall of prose - a price changes far more often than a
 * policy does. And the platform gets to frame the list in the API's
 * `renderFaq`, which is what stops a model from reading a list of answers as
 * the LIMIT of what the business does and answering "no" to anything absent.
 *
 * `verbatim` is for the answers where the wording IS the answer: a
 * no-guarantees disclaimer, an eligibility caveat, anything a company would
 * have its lawyer read before sending.
 */
export type FaqEntry = {
  question: string;
  answer: string;
  verbatim?: boolean;
};

/**
 * Reference material the business gave the agent - a price list, a menu, a
 * brochure, a web page, a screenshot. Every kind is turned into `text` once,
 * when it is added (see the `agent-resources` function), and that text is what
 * the agent reads; `source` only records where it came from.
 */
export type AgentResource = {
  id: string;
  kind: "text" | "file" | "image" | "url";
  title: string;
  text: string;
  source?: {
    uri?: string;
    name?: string;
    mime_type?: string;
    size?: number;
    url?: string;
  };
  extracted_at?: string;
};

export const MAX_RESOURCE_CHARS = 20_000;
export const MAX_RESOURCES_TOTAL_CHARS = 60_000;

export type AIAgentExtra = {
  mode?: "active" | "draft" | "inactive";
  description?: string;
  api_url?: string;
  api_key?: string;
  model?: string;
  // TODO: Add responses (openai), messages (anthropic), generate-content (google).
  protocol?: "a2a" | "chat_completions";
  max_messages?: number;
  temperature?: number;
  max_tokens?: number;
  thinking?: "minimal" | "low" | "medium" | "high";
  instructions?: string;
  // The answers the company wrote for the questions it gets most. Rendered as
  // its own prompt section rather than folded into `instructions` - see
  // `FaqEntry`.
  faq?: FaqEntry[];
  resources?: AgentResource[];
  // Reply only when the message is business this agent can handle - see the
  // API's `renderReplyScope`. Undefined ⇒ on: the guard is the default posture.
  on_topic_only?: boolean;
  // Whether the agent gets the `update_contact` tool (notes, tags, addresses,
  // lead moves). Undefined ⇒ on, so agents saved before the switch keep it.
  // Ignored by back_office agents: recording is their only output.
  update_contact?: boolean;
  send_inline_files_up_to_size_mb?: number;
  // Minutes the agent stays silent after a person from the business replies in
  // the thread. Undefined ⇒ `PAUSED_CONV_WINDOW`; 0 ⇒ never pause.
  pause_after_human_reply_minutes?: number;
  tools?: ToolConfig[];
  persona?: AgentPersona;
  skills?: SkillInstance[];
};

// ── Organization calendars (public.calendars) ──────────────────────────────
// `working_hours` is opaque jsonb server-side; these shapes are the contract
// between the CRM's calendar editor, the meeting-scheduling agent (which reads
// `working_hours` back verbatim via the MCP `check_availability` tool) and the
// public booking page's free-slot computation (`_shared/scheduling.ts`).

export type Weekday = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";

// One working interval, "HH:MM" 24h strings in the calendar's `timezone`.
export type WorkingHoursDay = { from: string; to: string };

// Per-weekday working hours, as one or more non-overlapping intervals (e.g. a
// lunch-break split: [{from:"08:00",to:"12:00"},{from:"13:00",to:"16:00"}]).
// A missing day, or an empty array, means the calendar is closed that day
// (the agent treats it as "business closed"); gaps between windows are
// closed too.
export type CalendarWorkingHours = Partial<Record<Weekday, WorkingHoursDay[]>>;

// public.booking_links.extra - per-link overrides for the public booking page.
export type BookingLinkExtra = {
  // How far ahead of `now` a slot must start to be offered (default 60).
  min_notice_minutes?: number;
  // How many days ahead /slots will answer for (default 30).
  horizon_days?: number;
  // Candidate start granularity; defaults to the link's duration_minutes.
  slot_step_minutes?: number;
  // Title for appointments booked through this link; defaults to the contact's
  // name.
  title?: string;
};
