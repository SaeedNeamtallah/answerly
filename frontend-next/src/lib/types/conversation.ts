export interface Conversation {
  id: number;
  owner_id: number;
  bot_integration_id?: number | null;
  bot_name?: string | null;
  telegram_customer_id?: number | null;
  customer_label: string;
  project_id: number;
  status: string;
  needs_human: boolean;
  assigned_to_user_id?: number | null;
  last_message_at?: string | null;
  last_error?: string | null;
  channel?: string | null;
  whatsapp_integration_id?: number | null;
  whatsapp_customer_id?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface ConversationMessage {
  id: number;
  conversation_id: number;
  sender_type: string;
  delivery_status?: string;
  text: string;
  agent_user_id?: number | null;
  telegram_message_id?: string | null;
  answer_sources_json?: Array<Record<string, unknown>> | null;
  retrieval_metadata_json?: Record<string, unknown> | null;
  created_at?: string;
}

export type MessageResolution = "approve" | "reject" | "confirm_sent" | "dismiss";

export interface ManualReplyPayload {
  text: string;
}
