import { Component, computed, inject, input } from "@angular/core";
import { DomSanitizer } from "@angular/platform-browser";
import {
  ArrowUpRight,
  ChevronRight,
  Code,
  Copy,
  Database,
  Hand,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-static";

// UI icons come from Lucide (ISC). The mark below is product art, drawn here.
const ICONS = {
  "arrow-up-right": ArrowUpRight,
  chevron: ChevronRight,
  code: Code,
  copy: Copy,
  database: Database,
  hand: Hand,
  search: Search,
  shield: ShieldCheck,
  sparkles: Sparkles,
  x: X,
} as const;

export type IconName = keyof typeof ICONS;

@Component({
  selector: "oee-icon",
  standalone: true,
  template: `<span class="icon" aria-hidden="true" [innerHTML]="svg()"></span>`,
})
export class Icon {
  name = input.required<IconName>();
  private sanitizer = inject(DomSanitizer);
  // Constant SVG strings from the bundled library, never user input.
  svg = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(ICONS[this.name()]),
  );
}

/**
 * The PergunteOEE mark: OpsAtlas's tile and diamond, with the gauge an OEE reading is.
 * Same family, different instrument.
 */
@Component({
  selector: "oee-mark",
  standalone: true,
  template: `<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
    <rect x="1" y="1" width="38" height="38" rx="10" fill="var(--ink)" />
    <path
      d="M10.5 27.5a11 11 0 1 1 19 0"
      fill="none"
      stroke="var(--line-strong)"
      stroke-width="2.5"
      stroke-linecap="round"
    />
    <path
      d="M10.5 27.5a11 11 0 0 1 16.4-14.2"
      fill="none"
      stroke="var(--crust)"
      stroke-width="2.5"
      stroke-linecap="round"
    />
    <path d="M20 17.5 23.5 21 20 24.5 16.5 21Z" fill="var(--surface)" />
  </svg>`,
})
export class Mark {}
