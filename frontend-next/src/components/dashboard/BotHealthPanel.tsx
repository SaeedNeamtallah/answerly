"use client";

import dynamic from "next/dynamic";

import type { WhatsAppIntegration } from "@/lib/api/whatsappIntegrations";
import type { BotIntegration } from "@/lib/types/bot";

import { LoadingState } from "@/components/shared/LoadingState";

const BotHealthPanelContent = dynamic(
  () => import("./BotHealthPanelContent").then((mod) => mod.BotHealthPanelContent),
  { ssr: false, loading: () => <LoadingState label="Loading bot health..." /> }
);

export function BotHealthPanel({
  bots,
  whatsappBots = [],
}: {
  bots: BotIntegration[];
  whatsappBots?: WhatsAppIntegration[];
}) {
  return <BotHealthPanelContent bots={bots} whatsappBots={whatsappBots} />;
}
