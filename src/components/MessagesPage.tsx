"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { usePhotoGram } from "@/components/PhotoGramShell";
import type { Conversation, ConversationMessage } from "@/lib/social";
import { createConversationsQuery, createMessagesQuery } from "@/lib/social";

type Props = {
  initialConversationId: string | null;
};

function otherParticipant(conversation: Conversation, currentUserId: string) {
  return conversation.participant_a === currentUserId
    ? conversation.profile_b
    : conversation.profile_a;
}

function compactTime(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return days < 2 ? "Yesterday" : `${days}d`;
}

function messageTime(value: string) {
  return new Date(value).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

function messageDayLabel(value: string) {
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return "TODAY";
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "YESTERDAY";
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).toUpperCase();
}

export function MessagesPage({ initialConversationId }: Props) {
  const { client, user, setAuthMode, notify } = usePhotoGram();
  const router = useRouter();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialConversationId);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [lastMessages, setLastMessages] = useState<
    Record<string, { content: string; created_at: string; sender_id: string }>
  >({});
  const [draft, setDraft] = useState("");
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [busy, setBusy] = useState(false);
  const [conversationMenuOpen, setConversationMenuOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const currentUserId = useRef(user?.id);
  const currentSelectedId = useRef(selectedId);
  const conversationRequest = useRef(0);
  const messageRequest = useRef(0);
  const [conversationsUserId, setConversationsUserId] = useState<string | null>(null);
  const [messagesLoadedFor, setMessagesLoadedFor] = useState<{
    userId: string;
    conversationId: string;
  } | null>(null);

  const loadConversations = useCallback(async () => {
    if (!client || !user) {
      setConversations([]);
      setLastMessages({});
      setLoadingConversations(false);
      return;
    }

    setLoadingConversations(true);
    const requestUserId = user.id;
    const requestNumber = ++conversationRequest.current;
    const { data, error } = await createConversationsQuery(client, user.id);
    if (
      currentUserId.current !== requestUserId ||
      conversationRequest.current !== requestNumber
    ) {
      return;
    }
    if (error) {
      notify(error.message);
      setLoadingConversations(false);
      return;
    }

    const rows = data ?? [];
    setConversations(rows);
    if (rows.length) {
      const { data: recentMessages, error: messagesError } = await client
        .from("messages")
        .select("id, conversation_id, sender_id, content, created_at")
        .in("conversation_id", rows.map((conversation) => conversation.id))
        .order("created_at", { ascending: false })
        .limit(500);
      if (
        currentUserId.current !== requestUserId ||
        conversationRequest.current !== requestNumber
      ) {
        return;
      }
      if (messagesError) {
        notify(messagesError.message);
      } else {
        const latest: typeof lastMessages = {};
        for (const message of recentMessages ?? []) {
          if (!latest[message.conversation_id]) {
            latest[message.conversation_id] = message;
          }
        }
        setLastMessages(latest);
      }
    } else {
      setLastMessages({});
    }

    setConversationsUserId(requestUserId);
    setSelectedId((current) => {
      if (current && rows.some((conversation) => conversation.id === current)) return current;
      if (initialConversationId && rows.some((conversation) => conversation.id === initialConversationId)) {
        return initialConversationId;
      }
      return rows[0]?.id ?? null;
    });
    setLoadingConversations(false);
  }, [client, initialConversationId, notify, user]);

  const loadMessages = useCallback(
    async (conversationId: string) => {
      if (!client || !user || currentSelectedId.current !== conversationId) return;
      const requestUserId = user.id;
      const requestNumber = ++messageRequest.current;
      setLoadingMessages(true);
      const { data, error } = await createMessagesQuery(client, conversationId);
      if (
        currentUserId.current !== requestUserId ||
        currentSelectedId.current !== conversationId ||
        messageRequest.current !== requestNumber
      ) {
        return;
      }
      if (error) {
        notify(error.message);
      } else {
        setMessages([...(data ?? [])].reverse());
        setMessagesLoadedFor({ userId: requestUserId, conversationId });
      }
      setLoadingMessages(false);
    },
    [client, notify, user],
  );

  useEffect(() => {
    currentUserId.current = user?.id;
  }, [user?.id]);

  useEffect(() => {
    currentSelectedId.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    void Promise.resolve().then(loadConversations);
  }, [loadConversations]);

  useEffect(() => {
    if (selectedId && user) void Promise.resolve().then(() => loadMessages(selectedId));
  }, [loadMessages, selectedId, user]);

  useEffect(() => {
    if (!client || !user) return;

    const channel = client
      .channel(`incoming-messages:${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `sender_id=neq.${user.id}`,
        },
        (payload) => {
          const conversationId =
            payload.new && typeof payload.new.conversation_id === "string"
              ? payload.new.conversation_id
              : null;
          if (conversationId && conversationId === selectedId) {
            void loadMessages(conversationId);
          }
          void loadConversations();
        },
      )
      .subscribe((status) => {
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          notify("Live message updates are unavailable. Try refreshing the conversation.");
        }
      });

    return () => {
      void client.removeChannel(channel);
    };
  }, [client, loadConversations, loadMessages, notify, selectedId, user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const visibleConversations = useMemo(
    () => (user && conversationsUserId === user.id ? conversations : []),
    [conversations, conversationsUserId, user],
  );
  const visibleLastMessages = useMemo(
    () => (user && conversationsUserId === user.id ? lastMessages : {}),
    [conversationsUserId, lastMessages, user],
  );
  const visibleMessages =
    user &&
    messagesLoadedFor?.userId === user.id &&
    messagesLoadedFor.conversationId === selectedId
      ? messages
      : [];
  const selectedConversation = visibleConversations.find(
    (conversation) => conversation.id === selectedId,
  );
  const recipient = selectedConversation && user
    ? otherParticipant(selectedConversation, user.id)
    : null;
  const recipientName = recipient?.username ?? "Conversation";

  const sortedConversations = useMemo(
    () =>
      [...visibleConversations].sort((first, second) => {
        const firstAt = visibleLastMessages[first.id]?.created_at ?? first.created_at;
        const secondAt = visibleLastMessages[second.id]?.created_at ?? second.created_at;
        return new Date(secondAt).getTime() - new Date(firstAt).getTime();
      }),
    [visibleConversations, visibleLastMessages],
  );

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || !user || !selectedId || busy) return;
    const content = draft.trim();
    if (!content) return;

    setBusy(true);
    const { error } = await client.from("messages").insert({
      conversation_id: selectedId,
      sender_id: user.id,
      content,
    });
    if (error) {
      notify(error.message);
    } else {
      setDraft("");
      await Promise.all([loadMessages(selectedId), loadConversations()]);
    }
    setBusy(false);
  }

  function selectConversation(conversationId: string) {
    setSelectedId(conversationId);
    setConversationMenuOpen(false);
    router.replace(`/messages?conversation=${encodeURIComponent(conversationId)}`, { scroll: false });
  }

  return (
    <main className="messages-page">
      {!user ? (
        <section className="state-card messages-auth-state">
          <h1>Messages</h1>
          <p>Sign in to start a conversation and receive messages.</p>
          <button className="button button-primary" type="button" onClick={() => setAuthMode("signin")}>
            Sign in
          </button>
        </section>
      ) : !client ? (
        <section className="state-card messages-auth-state" role="alert">
          <h1>Messages are unavailable</h1>
          <p>Connect PhotoGram to Supabase to send and receive messages.</p>
        </section>
      ) : (
        <section className="messages-workspace" aria-label="Messages">
          <aside className="conversation-list">
            <header className="conversation-list-header">
              <h1>Messages</h1>
              <p>Your conversations</p>
            </header>
            {loadingConversations && visibleConversations.length === 0 ? (
              <div className="conversation-list-loading" role="status">Loading conversations…</div>
            ) : sortedConversations.length ? (
              <ul>
                {sortedConversations.map((conversation) => {
                  const person = otherParticipant(conversation, user.id);
                  const latest = visibleLastMessages[conversation.id];
                  const preview = latest
                    ? `${latest.sender_id === user.id ? "You: " : ""}${latest.content}`
                    : "Start the conversation";
                  return (
                    <li key={conversation.id}>
                      <button
                        className={`conversation-item${conversation.id === selectedId ? " is-selected" : ""}`}
                        type="button"
                        aria-current={conversation.id === selectedId ? "true" : undefined}
                        onClick={() => selectConversation(conversation.id)}
                      >
                        <ProfileAvatar
                          name={person?.username ?? "PhotoGram member"}
                          imageUrl={person?.avatar_url}
                        />
                        <span className="conversation-copy">
                          <strong>{person?.username ?? "PhotoGram member"}</strong>
                          <span>{preview}</span>
                        </span>
                        <time dateTime={latest?.created_at ?? conversation.created_at}>
                          {compactTime(latest?.created_at ?? conversation.created_at)}
                        </time>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : loadingConversations ? null : (
              <div className="conversation-list-empty">
                <p>No conversations yet.</p>
                <Link className="text-button" href="/">
                  Find someone to message
                </Link>
              </div>
            )}
          </aside>

          <section className="selected-conversation" aria-label={`Conversation with ${recipientName}`}>
            {recipient ? (
              <>
                <header className="selected-conversation-header">
                  <ProfileAvatar name={recipient.username} imageUrl={recipient.avatar_url} />
                  <div>
                    <strong>{recipient.username}</strong>
                    <span>{`${recipient.first_name} ${recipient.last_name}`.trim()}</span>
                  </div>
                  <div className="message-header-menu">
                    <button
                      className="icon-button"
                      type="button"
                      aria-label="More conversation options"
                      aria-expanded={conversationMenuOpen}
                      onClick={() => setConversationMenuOpen((open) => !open)}
                    >
                      <Image src="/images/messages-more.svg" alt="" width={22} height={22} />
                    </button>
                    {conversationMenuOpen && (
                      <div className="message-options-menu">
                        <Link href={`/profile/${encodeURIComponent(recipient.username)}`}>
                          View profile
                        </Link>
                      </div>
                    )}
                  </div>
                </header>
                <div className="message-history" aria-live="polite">
                  {loadingMessages && visibleMessages.length === 0 ? (
                    <div className="conversation-list-loading" role="status">Loading messages…</div>
                  ) : visibleMessages.length ? (
                    visibleMessages.map((message, index) => {
                      const showDayLabel =
                        index === 0 ||
                        new Date(message.created_at).toDateString() !==
                          new Date(visibleMessages[index - 1].created_at).toDateString();
                      const own = message.sender_id === user.id;
                      return (
                        <div className="message-entry" key={message.id}>
                          {showDayLabel && (
                            <div className="message-day-label">
                              {messageDayLabel(message.created_at)}
                            </div>
                          )}
                          <article
                            className={`message-row${own ? " message-row-own" : ""}`}
                          >
                            <div className={`message-bubble${own ? " message-bubble-own" : ""}`}>
                              {message.content}
                            </div>
                            <div className="message-row-actions">
                              <time dateTime={message.created_at}>{messageTime(message.created_at)}</time>
                              <span>Reply</span>
                              <span>React</span>
                            </div>
                          </article>
                        </div>
                      );
                    })
                  ) : (
                    <div className="conversation-empty">
                      <ProfileAvatar name={recipient.username} imageUrl={recipient.avatar_url} size="large" />
                      <h2>{recipient.username}</h2>
                      <p>Send a message to start the conversation.</p>
                    </div>
                  )}
                  <div ref={bottomRef} />
                </div>
                <form className="message-composer" onSubmit={(event) => void sendMessage(event)}>
                  <input
                    aria-label="Write a message"
                    placeholder="Write a message…"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    maxLength={2000}
                  />
                  <button
                    className="button button-primary"
                    type="submit"
                    disabled={!draft.trim() || busy}
                  >
                    {busy ? "Sending…" : "Send"}
                  </button>
                </form>
              </>
            ) : (
              <div className="conversation-empty">
                <Image src="/images/sparkle.svg" alt="" width={30} height={30} />
                <h2>Make a connection</h2>
                <p>Choose someone’s profile and send them a message.</p>
              </div>
            )}
          </section>
        </section>
      )}
    </main>
  );
}
