import { HOME_AFTER_LOGIN } from "@/core/config/supabase";
import { SQB_CREDIT } from "@/core/config/practice";
import { EventHorizon } from "./EventHorizon";

/**
 * The first page visitors see: "Event horizon" (owner request 15 Dec 2026; replaced the 3D journey, which
 * was removed with three.js). "Begin the journey" opens the dashboard; the login gate sends visitors to
 * /login first and brings them back.
 */
export function HomePage() {
  return <EventHorizon beginHref={HOME_AFTER_LOGIN} credit={SQB_CREDIT} />;
}
