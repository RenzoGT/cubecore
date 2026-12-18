import { redirect } from "next/navigation";

export default function LockedDestination() {
  redirect("/login");
}
