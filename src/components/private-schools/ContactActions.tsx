"use client";

import { useEffect } from "react";
import { AtSign, Globe, Mail, MessageCircle, Navigation, Phone } from "lucide-react";
import { cn } from "@/lib/cn";
import type { EventKind } from "@/lib/private-schools";
import { sendAdEvent } from "./ad-events";
import { ILAN_BUTTON, ILAN_BUTTON_SECONDARY } from "./styles";

// Okul sayfasının iletişim düğmeleri. Her tıklama okulun raporuna sayılır
// (kişisel veri yok). Dış bağlantılar ücretli içerik: rel="sponsored".
// Önizlemede (panel) sayaç gönderilmez.

export type ContactLinks = {
  phone: { href: string; label: string } | null;
  whatsapp: string | null;
  website: string | null;
  email: string | null;
  instagram: { href: string; handle: string } | null;
  directions: string | null;
};

type Action = { kind: EventKind; href: string; label: string; icon: typeof Phone; external: boolean; detail?: string };

function actionsFor(links: ContactLinks): Action[] {
  const list: Action[] = [];
  if (links.phone) list.push({ kind: "click_phone", href: links.phone.href, label: "Ara", detail: links.phone.label, icon: Phone, external: false });
  if (links.whatsapp) list.push({ kind: "click_whatsapp", href: links.whatsapp, label: "WhatsApp", icon: MessageCircle, external: true });
  if (links.website) list.push({ kind: "click_website", href: links.website, label: "Web sitesi", icon: Globe, external: true });
  if (links.directions) list.push({ kind: "click_directions", href: links.directions, label: "Yol tarifi", icon: Navigation, external: true });
  if (links.email) list.push({ kind: "click_email", href: `mailto:${links.email}`, label: "E-posta", icon: Mail, external: false });
  if (links.instagram) list.push({ kind: "click_instagram", href: links.instagram.href, label: "Instagram", icon: AtSign, external: true });
  return list;
}

function ActionLink({ action, school, preview, primary, className }: { action: Action; school: string; preview: boolean; primary: boolean; className?: string }) {
  const Icon = action.icon;
  return (
    <a
      href={action.href}
      onClick={() => !preview && sendAdEvent(school, action.kind)}
      {...(action.external ? { target: "_blank", rel: "sponsored noopener noreferrer" } : {})}
      className={cn(primary ? ILAN_BUTTON : ILAN_BUTTON_SECONDARY, className)}
    >
      <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
      <span>{action.label}</span>
      {action.detail && <span className="tabular hidden font-normal opacity-80 sm:inline">{action.detail}</span>}
    </a>
  );
}

export function ContactActions({ school, links, preview = false }: { school: string; links: ContactLinks; preview?: boolean }) {
  const actions = actionsFor(links);
  if (actions.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {actions.map((action, index) => (
        <ActionLink key={action.kind} action={action} school={school} preview={preview} primary={index === 0} />
      ))}
    </div>
  );
}

/** Telefonda alt kenarda sabit iki düğme (Ara / WhatsApp ya da ilk iki eylem). */
export function StickyContactBar({ school, links, preview = false }: { school: string; links: ContactLinks; preview?: boolean }) {
  const actions = actionsFor(links).slice(0, 2);
  if (actions.length === 0) return null;
  return (
    <div className="ilan ilan-sticky fixed inset-x-0 bottom-0 z-40 border-t border-[var(--ilan-line)] bg-[var(--ilan-panel)]/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
      <div className="flex gap-2">
        {actions.map((action, index) => (
          <ActionLink key={action.kind} action={action} school={school} preview={preview} primary={index === 0} className="flex-1" />
        ))}
      </div>
    </div>
  );
}

/** Sayfa açılışını bir kez sayar (önizlemede değil). */
export function PageViewBeacon({ school }: { school: string }) {
  useEffect(() => {
    sendAdEvent(school, "page_view");
  }, [school]);
  return null;
}
