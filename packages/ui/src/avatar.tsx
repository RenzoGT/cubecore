export function Avatar({
  initials,
  src,
  className = "cc-avatar",
}: {
  initials: string;
  src?: string;
  className?: string;
}) {
  return (
    <span className={className} aria-hidden="true">
      {src ? <img src={src} alt="" /> : initials}
    </span>
  );
}
