import { Suspense } from "react";
import { MessagesPage } from "@/components/MessagesPage";

export default function Page(props: PageProps<"/messages">) {
  return (
    <Suspense
      fallback={
        <main className="messages-page">
          <div className="feed-loading" role="status">
            <span className="loading-spinner" />
            <span>Loading messages…</span>
          </div>
        </main>
      }
    >
      <MessagesRoute searchParams={props.searchParams} />
    </Suspense>
  );
}

async function MessagesRoute({
  searchParams,
}: {
  searchParams: PageProps<"/messages">["searchParams"];
}) {
  const { conversation } = await searchParams;
  const initialConversationId =
    typeof conversation === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      conversation,
    )
      ? conversation
      : null;

  return <MessagesPage initialConversationId={initialConversationId} />;
}
