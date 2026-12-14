revoke insert on public.subscriptions, public.conversations, public.messages
  from authenticated;

grant insert (subscriber_id, creator_id)
  on public.subscriptions to authenticated;

grant insert (participant_a, participant_b)
  on public.conversations to authenticated;

grant insert (conversation_id, sender_id, content)
  on public.messages to authenticated;
