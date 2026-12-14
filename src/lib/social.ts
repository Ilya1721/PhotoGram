import type { QueryData, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export function createConversationsQuery(
  client: SupabaseClient<Database>,
  userId: string,
) {
  return client
    .from("conversations")
    .select(
      `
        id,
        participant_a,
        participant_b,
        created_at,
        profile_a:profiles!conversations_participant_a_fkey(id, username, first_name, last_name, avatar_url),
        profile_b:profiles!conversations_participant_b_fkey(id, username, first_name, last_name, avatar_url)
      `,
    )
    .or(`participant_a.eq.${userId},participant_b.eq.${userId}`)
    .order("created_at", { ascending: false });
}

export type Conversation = QueryData<ReturnType<typeof createConversationsQuery>>[number];

export function createMessagesQuery(
  client: SupabaseClient<Database>,
  conversationId: string,
) {
  return client
    .from("messages")
    .select(
      `
        id,
        conversation_id,
        sender_id,
        content,
        created_at,
        sender:profiles!messages_sender_id_fkey(username, avatar_url)
      `,
    )
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(500);
}

export type ConversationMessage = QueryData<ReturnType<typeof createMessagesQuery>>[number];

export async function getOrCreateConversation(
  client: SupabaseClient<Database>,
  currentUserId: string,
  otherUserId: string,
) {
  if (currentUserId === otherUserId) {
    throw new Error("You can’t start a conversation with yourself.");
  }

  const participant_a = currentUserId < otherUserId ? currentUserId : otherUserId;
  const participant_b = currentUserId < otherUserId ? otherUserId : currentUserId;

  const findConversation = () =>
    client
      .from("conversations")
      .select("id")
      .eq("participant_a", participant_a)
      .eq("participant_b", participant_b)
      .maybeSingle();

  const existing = await findConversation();
  if (existing.error) throw existing.error;
  if (existing.data) return existing.data.id;

  const created = await client
    .from("conversations")
    .insert({ participant_a, participant_b })
    .select("id")
    .single();

  if (!created.error) return created.data.id;
  if (created.error.code !== "23505") throw created.error;

  const afterConflict = await findConversation();
  if (afterConflict.error) throw afterConflict.error;
  if (!afterConflict.data) {
    throw new Error("The conversation could not be opened. Please try again.");
  }
  return afterConflict.data.id;
}
