import {
  Droplet,
  Hammer,
  Paintbrush,
  Settings,
  Sparkles,
  Wind,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react';

const iconMap: Record<string, LucideIcon> = {
  zap: Zap,
  droplet: Droplet,
  hammer: Hammer,
  wrench: Wrench,
  tool: Settings,
  wind: Wind,
  paintbrush: Paintbrush,
  sparkles: Sparkles,
};

export function getCategoryIcon(iconName?: string | null): LucideIcon {
  if (!iconName) return Wrench;
  return iconMap[iconName.toLowerCase()] ?? Wrench;
}
