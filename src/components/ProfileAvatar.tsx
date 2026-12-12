import Image from "next/image";

type Props = {
  name: string;
  imageUrl?: string | null;
  size?: "small" | "large";
};

export function ProfileAvatar({ name, imageUrl, size = "small" }: Props) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return imageUrl ? (
    <Image
      className={`avatar avatar-${size}`}
      src={imageUrl}
      alt=""
      width={size === "large" ? 54 : 44}
      height={size === "large" ? 54 : 44}
      unoptimized
    />
  ) : (
    <span className={`avatar avatar-placeholder avatar-${size}`} aria-hidden="true">
      {initials || (
        <Image
          src="/images/account-avatar.png"
          alt=""
          width={size === "large" ? 54 : 44}
          height={size === "large" ? 54 : 44}
        />
      )}
    </span>
  );
}
