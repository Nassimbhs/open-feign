export type GanttDependencyType = 'FS' | 'SS' | 'FF' | 'SF';

export type GanttTask = {
    id: string;
    // Optional hierarchy: if present, this task belongs to the given project id.
    parentId?: string;
    name: string;
    start: string; // ISO date (YYYY-MM-DD)
    end: string; // ISO date (YYYY-MM-DD)
    progress: number; // 0..100
    dependencies: string[]; // task ids

    // Optional/advanced
    plannedStart?: string; // ISO date (YYYY-MM-DD)
    plannedEnd?: string; // ISO date (YYYY-MM-DD)
    assignees?: string[];
    // Resources allocation (e.g. persons/teams). Displayed in the Gantt when enabled.
    resources?: string[];

    // Internal styling hooks (computed)
    customClass?: string;
};

