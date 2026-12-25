"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { MessageCircle } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { AuthDialog, type AuthMode } from "@/components/AuthDialog";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { getSupabaseClient } from "@/lib/supabase";

export type Profile = {
  id: string;
  username: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
  date_of_birth: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  gender: string | null;
  relationship_status: string | null;
  interests: string[];
};

type PhotoGramContextValue = {
  client: ReturnType<typeof getSupabaseClient>;
  user: User | null;
  profile: Profile | null;
  authMode: AuthMode | null;
  setAuthMode: (mode: AuthMode | null) => void;
  notify: (message: string) => void;
  displayName: string;
  username: string;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const PhotoGramContext = createContext<PhotoGramContextValue | null>(null);

export function usePhotoGram() {
  const context = useContext(PhotoGramContext);
  if (!context) throw new Error("usePhotoGram must be used within PhotoGramShell.");
  return context;
}

export function PhotoGramShell({ children }: { children: ReactNode }) {
  const client = useMemo(() => getSupabaseClient(), []);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(""), 5000);
  }, []);

  useEffect(() => {
    if (!client) return;

    let active = true;
    const subscription = client.auth.onAuthStateChange((event, session) => {
      setProfile(null);
      setUser(session?.user ?? null);
      if (event === "PASSWORD_RECOVERY") setAuthMode("update-password");
    }).data.subscription;

    void client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        notify(error.message);
        return;
      }
      setUser(data.session?.user ?? null);
      if (window.location.hash.includes("type=recovery")) {
        setAuthMode("update-password");
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [client, notify]);

  useEffect(() => {
    if (!client || !user) return;

    let active = true;
    void client
      .from("profiles")
      .select("id, username, first_name, last_name, avatar_url, date_of_birth, country, region, city, gender, relationship_status, interests")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          notify(error.message);
          return;
        }
        setProfile(data);
      });

    return () => {
      active = false;
    };
  }, [client, notify, user]);

  const currentProfile = profile?.id === user?.id ? profile : null;
  const displayName = currentProfile
    ? `${currentProfile.first_name} ${currentProfile.last_name}`
    : user?.user_metadata?.first_name
      ? `${user.user_metadata.first_name} ${user.user_metadata.last_name ?? ""}`.trim()
      : user?.email ?? "Your account";
  const username = currentProfile?.username ?? user?.email?.split("@")[0] ?? "your account";

  async function signOut() {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) {
      notify(error.message);
      return;
    }
    setProfile(null);
    notify("You’re signed out.");
  }

  const refreshProfile = useCallback(async () => {
    if (!client || !user) {
      setProfile(null);
      return;
    }
    const { data, error } = await client
      .from("profiles")
      .select("id, username, first_name, last_name, avatar_url, date_of_birth, country, region, city, gender, relationship_status, interests")
      .eq("id", user.id)
      .maybeSingle();
    if (error) {
      notify(error.message);
      return;
    }
    setProfile(data);
  }, [client, notify, user]);

  const contextValue: PhotoGramContextValue = {
    client,
    user,
    profile: currentProfile,
    authMode,
    setAuthMode,
    notify,
    displayName,
    username,
    signOut,
    refreshProfile,
  };

  return (
    <PhotoGramContext.Provider value={contextValue}>
      <div className="app-shell">
        <header className="topbar">
          <div className="topbar-inner">
            <Link className="brand" href="/" aria-label="PhotoGram home">
              <Image className="brand-logo" src="/images/photogram-mark.png" alt="" width={36} height={36} />
              <span>PhotoGram</span>
            </Link>
            <nav className="topbar-actions" aria-label="Account">
              {user ? (
                <>
                  <Link className="messages-link" href="/messages" aria-label="Messages">
                    <MessageCircle aria-hidden="true" size={18} />
                    <span>Messages</span>
                  </Link>
                  <Link className="topbar-user" href={`/profile/${encodeURIComponent(username)}`}>
                    <ProfileAvatar name={displayName} imageUrl={currentProfile?.avatar_url} />
                    <span>{username}</span>
                  </Link>
                  <button className="text-button" type="button" onClick={() => void signOut()}>
                    Sign out
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="text-button signin-link"
                    type="button"
                    onClick={() => setAuthMode("signin")}
                  >
                    Sign in
                  </button>
                  <button
                    className="button button-primary signup-link"
                    type="button"
                    onClick={() => setAuthMode("signup")}
                  >
                    Sign up
                  </button>
                </>
              )}
            </nav>
          </div>
        </header>
        {children}
        {authMode && client && (
          <AuthDialog
            client={client}
            mode={authMode}
            initialEmail={user?.email ?? ""}
            onClose={() => setAuthMode(null)}
            onModeChange={setAuthMode}
            onSuccess={(notice) => {
              setAuthMode(null);
              notify(notice ?? "Welcome to PhotoGram.");
            }}
          />
        )}
        {toast && (
          <div className="toast" role="status">
            <span>{toast}</span>
            <button type="button" aria-label="Dismiss notification" onClick={() => setToast("")}>
              ×
            </button>
          </div>
        )}
      </div>
    </PhotoGramContext.Provider>
  );
}
