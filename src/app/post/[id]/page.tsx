import { PostDetailPage } from "@/components/PostDetailPage";

export default async function Page({ params }: PageProps<"/post/[id]">) {
  const { id } = await params;
  return <PostDetailPage postId={id} />;
}
