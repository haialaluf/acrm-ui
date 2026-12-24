/** What a webhook can listen to, and when. The labels are translation keys. */
export const WEBHOOK_TABLES: Record<string, string> = {
  messages: "Messages",
  conversations: "Conversations",
  organizations_addresses: "Accounts",
  contacts: "Contacts",
  contacts_addresses: "Contact addresses",
  logs: "Logs",
};

export const WEBHOOK_OPERATIONS: Record<string, string> = {
  insert: "Insert",
  update: "Update",
};
