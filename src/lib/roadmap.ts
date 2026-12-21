import roadmapJson from '../content/data/roadmap.json';

export type RoadmapLang = 'ru' | 'en';
export type RoadmapStatus = 'research' | 'planned' | 'in_progress' | 'done';

export interface RoadmapText {
  ru: string;
  en: string;
}

export interface RoadmapRef {
  repo?: string;
  number?: number;
}

export interface RoadmapItemLinks {
  issue?: RoadmapRef;
  pr?: RoadmapRef;
  release?: string;
  doc?: string;
}

export interface RoadmapItem {
  id: string;
  milestone: string;
  status: RoadmapStatus;
  area: string;
  repo?: string;
  breaking?: boolean;
  archived?: boolean;
  dependsOn?: string[];
  title: RoadmapText;
  description: RoadmapText;
  links?: RoadmapItemLinks;
}

export interface RoadmapMilestone {
  id: string;
  version?: string;
  additional?: boolean;
  title: RoadmapText;
  summary?: RoadmapText;
  eta?: RoadmapText;
}

export interface RoadmapData {
  repos: Record<string, string>;
  milestones: RoadmapMilestone[];
  items: RoadmapItem[];
}

export interface ArchiveEntry {
  version: string;
  milestone: RoadmapMilestone;
  items: RoadmapItem[];
}

export interface RoadmapModel {
  repos: Record<string, string>;
  milestones: RoadmapMilestone[];
  items: RoadmapItem[];
  activeItems: RoadmapItem[];
  completedItems: RoadmapItem[];
  boardItems: RoadmapItem[];
  activeMilestones: RoadmapMilestone[];
  completedMilestones: RoadmapMilestone[];
  completedMilestoneIds: Set<string>;
  itemsByMilestone: Map<string, RoadmapItem[]>;
  archiveEntries: ArchiveEntry[];
}

const data = roadmapJson as unknown as RoadmapData;

export const ROADMAP_STATUS_ORDER: RoadmapStatus[] = ['research', 'planned', 'in_progress', 'done'];

export const ROADMAP_STATUS_META: Record<
  RoadmapStatus,
  { ru: string; en: string; textClass: string; dotClass: string }
> = {
  research: {
    ru: 'Идеи / R&D',
    en: 'Ideas / R&D',
    textClass: 'text-purple-400',
    dotClass: 'bg-purple-400',
  },
  planned: {
    ru: 'Запланировано',
    en: 'Planned',
    textClass: 'text-sky-400',
    dotClass: 'bg-sky-400',
  },
  in_progress: {
    ru: 'В работе',
    en: 'In Progress',
    textClass: 'text-amber-400',
    dotClass: 'bg-amber-400 animate-pulse',
  },
  done: {
    ru: 'Готово',
    en: 'Done',
    textClass: 'text-emerald-400',
    dotClass: 'bg-emerald-400',
  },
};

export function getRoadmapModel(source: RoadmapData = data): RoadmapModel {
  const repos = source.repos;
  const milestones = source.milestones;
  const items = source.items.filter((item) => !item.archived);

  const itemsByMilestone = new Map<string, RoadmapItem[]>();
  for (const item of items) {
    const list = itemsByMilestone.get(item.milestone) ?? [];
    list.push(item);
    itemsByMilestone.set(item.milestone, list);
  }

  const completedMilestoneIds = new Set<string>();
  for (const milestone of milestones) {
    const milestoneItems = itemsByMilestone.get(milestone.id) ?? [];
    if (milestoneItems.length > 0 && milestoneItems.every((item) => item.status === 'done')) {
      completedMilestoneIds.add(milestone.id);
    }
  }

  const activeMilestones = milestones.filter((milestone) => !completedMilestoneIds.has(milestone.id));
  const completedMilestones = milestones.filter((milestone) => completedMilestoneIds.has(milestone.id));
  const activeItems = items.filter((item) => !completedMilestoneIds.has(item.milestone));
  const completedItems = items.filter((item) => completedMilestoneIds.has(item.milestone));

  const archiveEntries: ArchiveEntry[] = completedMilestones.map((milestone) => ({
    version: getArchiveVersion(milestone),
    milestone,
    items: itemsByMilestone.get(milestone.id) ?? [],
  }));

  return {
    repos,
    milestones,
    items,
    activeItems,
    completedItems,
    boardItems: activeItems,
    activeMilestones,
    completedMilestones,
    completedMilestoneIds,
    itemsByMilestone,
    archiveEntries,
  };
}

export function getArchiveVersion(milestone: RoadmapMilestone): string {
  return (milestone.version || milestone.id).trim();
}

export function getMilestoneItems(model: RoadmapModel, milestoneId: string): RoadmapItem[] {
  return model.itemsByMilestone.get(milestoneId) ?? [];
}

export function findArchiveEntry(version: string, model: RoadmapModel = getRoadmapModel()): ArchiveEntry | null {
  const target = version.trim().toLowerCase();
  return (
    model.archiveEntries.find(
      (entry) =>
        entry.version.toLowerCase() === target || entry.milestone.id.toLowerCase() === target,
    ) ?? null
  );
}

export function findArchiveByReleaseTag(
  tag: string,
  model: RoadmapModel = getRoadmapModel(),
): ArchiveEntry | null {
  const raw = tag.trim().toLowerCase();
  if (!raw) return null;
  const withoutPrerelease = raw.replace(/[-+].*$/, '');
  const candidates = new Set([
    raw,
    raw.replace(/^v/, ''),
    `v${raw.replace(/^v/, '')}`,
    withoutPrerelease,
    withoutPrerelease.replace(/^v/, ''),
    `v${withoutPrerelease.replace(/^v/, '')}`,
  ]);

  return (
    model.archiveEntries.find((entry) => {
      const values = [
        entry.version.toLowerCase(),
        entry.milestone.id.toLowerCase(),
        entry.version.toLowerCase().replace(/^v/, ''),
      ];
      return values.some((value) => candidates.has(value));
    }) ?? null
  );
}

export function getRepoBaseUrl(repo: string | undefined, repos: Record<string, string> = data.repos): string {
  return (repo && repos[repo]) || repos.SaviorBill || 'https://github.com/UNVISLATE/SaviorBill';
}

export function issueUrl(repo: string | undefined, num: number | undefined, repos?: Record<string, string>): string {
  if (!num) return '#';
  return `${getRepoBaseUrl(repo, repos)}/issues/${num}`;
}

export function prUrl(repo: string | undefined, num: number | undefined, repos?: Record<string, string>): string {
  if (!num) return '#';
  return `${getRepoBaseUrl(repo, repos)}/pull/${num}`;
}
