import { ProfilePage } from "@/components/ProfilePage";

export default async function Page({
  params,
}: PageProps<"/profile/[username]">) {
  const { username } = await params;
  return <ProfilePage username={username.toLowerCase()} />;
}
