import { redirect } from "next/navigation";
import { ROUTES } from "@/constants";

export default function ECollectionRedirectPage() {
  redirect(ROUTES.EXPLORE);
}
