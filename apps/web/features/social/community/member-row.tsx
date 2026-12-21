"use client";

import { Avatar } from "@repo/ui/avatar";
import type { ReactNode } from "react";
import { initials } from "./copy.ts";
import type { Destination, MemberSummary } from "./types.ts";

export function MemberRow({
  member,
  onNavigate,
  children,
  detail,
}: {
  member: MemberSummary;
  onNavigate: (destination: Destination) => void;
  children?: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <li className="cm-member" data-member={member.id}>
      <button
        type="button"
        className="cm-member-link"
        onClick={() => onNavigate({ kind: "profile", handle: member.handle })}
      >
        <Avatar
          initials={initials(member.displayName)}
          className="cc-avatar cm-avatar"
        />
        <span className="cm-member-text">
          <strong>{member.displayName}</strong>
          <span className="cm-handle">@{member.handle}</span>
          {detail}
        </span>
      </button>
      {children && <span className="cm-member-actions">{children}</span>}
    </li>
  );
}
