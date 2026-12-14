import type { QueryData, SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

export function createFeedQuery(client: SupabaseClient<Database>) {
  return client
    .from("posts")
    .select(
      `
        id,
        user_id,
        image_path,
        caption,
        created_at,
        profiles:profiles!posts_user_id_fkey(username, first_name, last_name, avatar_url),
        likes(user_id),
        comments(
          id,
          user_id,
          content,
          created_at,
          profiles:profiles!comments_user_id_fkey(username)
        )
      `,
    )
    .order("created_at", { ascending: false })
    .limit(30);
}

export type FeedPost = QueryData<ReturnType<typeof createFeedQuery>>[number];

export function createPostDetailQuery(
  client: SupabaseClient<Database>,
  postId: string,
) {
  return client
    .from("posts")
    .select(
      `
        id,
        user_id,
        image_path,
        caption,
        created_at,
        profiles:profiles!posts_user_id_fkey(username, first_name, last_name, avatar_url),
        likes(user_id),
        comments(
          id,
          user_id,
          content,
          created_at,
          profiles:profiles!comments_user_id_fkey(username, first_name, last_name, avatar_url)
        )
      `,
    )
    .eq("id", postId)
    .maybeSingle();
}

export type PostDetail = NonNullable<
  QueryData<ReturnType<typeof createPostDetailQuery>>
>;
