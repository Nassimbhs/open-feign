import { AfterViewInit, Component, DestroyRef, ElementRef, Injector, ViewChild, computed, effect, inject, signal } from '@angular/core';
import { NgIf } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DropdownModule } from 'primeng/dropdown';
import { MultiSelectModule } from 'primeng/multiselect';
import { TableModule } from 'primeng/table';
import { TooltipModule } from 'primeng/tooltip';
import { GanttStoreService } from '../../core/gantt/gantt-store.service';
import { GanttTask } from '../../core/gantt/models/gantt-task.model';
import { toPng } from 'html-to-image';

type ViewMode = 'Day' | 'Week';
type GridLinesMode = 'both' | 'vertical' | 'horizontal' | 'none';

type FrappeTask = {
    id: string;
    name: string;
    // Real task name (always the task's true name, even if `name` is repurposed for display).
    taskName?: string;
    resourceNames?: string[];
    plannedStart?: string;
    plannedEnd?: string;
    start: string;
    end: string;
    progress: number;
    dependencies?: string;
    custom_class?: string;
};

type FrappeGanttOptions = {
    view_mode?: ViewMode;
    header_height?: number;
    bar_height?: number;
    padding?: number;
    popup_trigger?: string;
    custom_popup_html?: (task: FrappeTask) => string;
    on_click?: (task: FrappeTask) => void;
    on_date_change?: (task: FrappeTask, start: Date, end: Date) => void;
    on_progress_change?: (task: FrappeTask, progress: number) => void;
};

@Component({
    selector: 'app-gantt',
    standalone: true,
    imports: [NgIf, FormsModule, ButtonModule, CheckboxModule, DropdownModule, MultiSelectModule, TableModule, TooltipModule],
    templateUrl: './gantt.component.html',
    styleUrl: './gantt.component.scss'
})
export class GanttComponent implements AfterViewInit {
    private readonly store = inject(GanttStoreService);
    private readonly destroyRef = inject(DestroyRef);
    private readonly injector = inject(Injector);

    @ViewChild('ganttHost', { static: true }) ganttHost!: ElementRef<HTMLDivElement>;
    @ViewChild('gridShell', { static: true }) gridShell!: ElementRef<HTMLDivElement>;
    @ViewChild('ganttRoot', { static: true }) ganttRoot!: ElementRef<HTMLDivElement>;

    readonly tasks = this.store.tasks;
    readonly viewMode = signal<ViewMode>('Week');
    // When enabled, Gantt bar labels show resources instead of task name.
    readonly showResourceLabel = signal(false);
    // Duration is always calculated in calendar days (Week is the only supported view).

    // Working days configuration (0=Sun..6=Sat). Default: ALL days selected.
    // (So duration is based on "working days" by default, but matches calendar days until you uncheck days.)
    readonly workingDays = signal<number[]>([1, 2, 3, 4, 5, 6, 0]);
    // Mark non-working days (weekends / excluded days) with vertical shading.
    readonly markNonWorkingDays = signal(true);

    readonly gridLinesMode = signal<GridLinesMode>('both');
    readonly gridLinesOptions: Array<{ label: string; value: GridLinesMode }> = [
        { label: 'Grid: Both', value: 'both' },
        { label: 'Grid: Vertical', value: 'vertical' },
        { label: 'Grid: Horizontal', value: 'horizontal' },
        { label: 'Grid: None', value: 'none' }
    ];

    readonly workingDayOptions = [
        { label: 'Mon', value: 1 },
        { label: 'Tue', value: 2 },
        { label: 'Wed', value: 3 },
        { label: 'Thu', value: 4 },
        { label: 'Fri', value: 5 },
        { label: 'Sat', value: 6 },
        { label: 'Sun', value: 0 },
    ];

    private rescheduling = false;

    selectedRow: GanttTask | null = null;
    selectedId: string | null = null;

    private gantt: any | null = null;

    readonly leftPaneWidthPx = signal<number>(0);
    private readonly layoutVersion = signal(0);

    private resizing = false;
    private resizeStartX = 0;
    private resizeStartWidth = 0;
    private readonly minLeftPanePx = 280;

    // Tree expand/collapse: when a project is collapsed, hide its child rows on both:
    // - the left table
    // - the Gantt timeline
    readonly expandedProjectIds = signal<Set<string>>(new Set());

    readonly visibleBaseTasks = computed(() => {
        const all = this.tasks();
        const expanded = this.expandedProjectIds();
        return all.filter((t) => !t.parentId || expanded.has(t.parentId));
    });

    private readonly renderedTasks = computed(() => {
        const base = this.visibleBaseTasks();
        const showResources = this.showResourceLabel();
        const main = base.map((t) => ({ ...t, customClass: !t.parentId ? 'project-grey' : undefined }));
        return main.map((t) => toFrappeTask(t, showResources));
    });

    /**
     * Rows shown in the left table: projects first, then their child tasks/jalon indented under them.
     * We keep original object references (from `this.tasks()`) so inline editing + selection keep working.
     */
    readonly displayRows = computed(() => {
        const all = this.tasks();
        const expanded = this.expandedProjectIds();
        const projects = all
            .filter((t) => !t.parentId)
            .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

        const rows: GanttTask[] = [];
        for (const p of projects) {
            rows.push(p);
            if (expanded.has(p.id)) {
                const children = all
                    .filter((t) => t.parentId === p.id)
                    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
                rows.push(...children);
            }
        }

        // If there are tasks without a project (parentId missing but also not a project), append them.
        const orphan = all.filter((t) => !t.parentId && !projects.some((p) => p.id === t.id));
        rows.push(...orphan);

        return rows;
    });

    ngAfterViewInit(): void {
        this.initLeftPaneWidth();
        this.initExpandedProjects();
        effect(
            async () => {
                // Trigger gantt re-render on divider resize.
                this.layoutVersion();
                // Re-render on working-day settings changes.
                const working = this.workingDays();
                const markNonWorking = this.markNonWorkingDays();
                const gridMode = this.gridLinesMode();

                const host = this.ganttHost.nativeElement;
                host.innerHTML = '';

                const tasks = this.renderedTasks();
                const view_mode = this.viewMode();

                const GanttCtor = (window as any).Gantt;
                if (!GanttCtor) {
                    throw new Error('Frappe Gantt not loaded. Check angular.json scripts.');
                }
                this.gantt = new GanttCtor(host, tasks, this.createOptions(view_mode));
                moveTaskLabelsLeftOfBars(host);
                renderJalonRombusMarkers(host, tasks);
                bringBarsToFront(host);
                fixSvgBackground(host);
                addDateTooltips(host, this.gantt);
                enableTimelineHoverTooltip(host, this.gantt);
                if (view_mode === 'Week') {
                    renderWeekHeader(host, this.gantt);
                }
                renderNonWorkingDayBands(host, this.gantt, new Set(working), markNonWorking);
                applyGridLinesMode(host, gridMode);
                syncVisibleScrollToTasks(host);
                wireVerticalScrollSync(this.gridShell.nativeElement, host, getGanttScrollOffsetPx(this.createOptions(view_mode)));
                if (this.selectedId) {
                    selectBar(host, this.selectedId);
                }
            },
            { injector: this.injector }
        );

        this.destroyRef.onDestroy(() => {
            this.ganttHost.nativeElement.innerHTML = '';
            this.gantt = null;
        });
    }

    private initExpandedProjects(): void {
        const all = this.tasks();
        const projects = all.filter((t) => !t.parentId).map((p) => p.id);
        // Default: expand all projects.
        this.expandedProjectIds.set(new Set(projects));
    }

    isProjectExpanded(projectId: string): boolean {
        return this.expandedProjectIds().has(projectId);
    }

    toggleProject(projectId: string): void {
        const current = this.expandedProjectIds();
        const next = new Set(current);
        if (next.has(projectId)) next.delete(projectId);
        else next.add(projectId);
        this.expandedProjectIds.set(next);
    }

    private initLeftPaneWidth(): void {
        const root = this.ganttRoot?.nativeElement;
        if (!root) return;
        const rootWidth = root.getBoundingClientRect().width || 0;
        if (rootWidth <= 0) return;

        const initial = Math.round(rootWidth * 0.45);
        const max = rootWidth - this.minLeftPanePx;
        this.leftPaneWidthPx.set(this.clamp(initial, this.minLeftPanePx, Math.max(this.minLeftPanePx, max)));
    }

    startResize(ev: PointerEvent): void {
        // On small screens the layout stacks and the divider becomes horizontal.
        if (window.innerWidth <= 1199) return;

        // Only respond to left click (mouse) and primary touch.
        if (ev.pointerType === 'mouse' && ev.button !== 0) return;
        ev.preventDefault();
        ev.stopPropagation();

        const root = this.ganttRoot.nativeElement;
        const rootWidth = root.getBoundingClientRect().width || 0;
        if (rootWidth <= 0) return;

        this.resizing = true;
        this.resizeStartX = ev.clientX;
        this.resizeStartWidth = this.leftPaneWidthPx() || Math.round(rootWidth * 0.45);

        (ev.currentTarget as HTMLElement | null)?.setPointerCapture?.(ev.pointerId);

        const onMove = (moveEv: PointerEvent) => {
            if (!this.resizing) return;
            const delta = moveEv.clientX - this.resizeStartX;
            const next = this.resizeStartWidth + delta;
            const min = this.minLeftPanePx;
            const max = Math.max(min, rootWidth - min);
            this.leftPaneWidthPx.set(this.clamp(next, min, max));
        };

        const onUp = () => {
            this.resizing = false;
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);

            // Re-render gantt so the SVG width recalculates after resizing.
            this.layoutVersion.update((v) => v + 1);
        };

        window.addEventListener('pointermove', onMove, { passive: true });
        window.addEventListener('pointerup', onUp, { passive: true } as any);
    }

    private clamp(v: number, min: number, max: number): number {
        return Math.min(max, Math.max(min, v));
    }

    private createOptions(view_mode: ViewMode): FrappeGanttOptions {
        const frappeViewMode = view_mode === 'Week' ? 'Day' : view_mode;
        return {
            view_mode: frappeViewMode,
            header_height: 58,
            bar_height: 24,
            padding: 18,
            popup_trigger: 'mouseover',
            custom_popup_html: (task) => {
                const days = this.durationDays(task.start, task.end);
                const durationText = days === 1 ? '1 day' : `${days} days`;
                const realName = task.taskName ?? task.name;
                const resText = Array.isArray(task.resourceNames) && task.resourceNames.length ? task.resourceNames.join(', ') : '';
                const plannedText =
                    task.plannedStart && task.plannedEnd
                        ? `${task.plannedStart} → ${task.plannedEnd}`
                        : '';

                if (isBaselineTask(task.id)) {
                    return `<div class="gantt-popup-content">
                        <div class="gantt-popup-title">${escapeHtml(realName)}</div>
                        <div class="gantt-popup-row">Planned: ${escapeHtml(task.start)} → ${escapeHtml(task.end)}</div>
                        <div class="gantt-popup-row">Duration: ${escapeHtml(durationText)}</div>
                        ${resText ? `<div class="gantt-popup-row">Resources: ${escapeHtml(resText)}</div>` : ``}
                    </div>`;
                }
                return `<div class="gantt-popup-content">
                    <div class="gantt-popup-title">${escapeHtml(realName)}</div>
                    <div class="gantt-popup-row">Start: ${escapeHtml(task.start)}</div>
                    <div class="gantt-popup-row">End: ${escapeHtml(task.end)}</div>
                    <div class="gantt-popup-row">Duration: ${escapeHtml(durationText)}</div>
                    ${plannedText ? `<div class="gantt-popup-row">Planned: ${escapeHtml(plannedText)}</div>` : ``}
                    <div class="gantt-popup-row">Progress: ${Number(task.progress ?? 0)}%</div>
                    ${resText ? `<div class="gantt-popup-row">Resources: ${escapeHtml(resText)}</div>` : ``}
                </div>`;
            },
            on_click: (task) => {
                const realId = stripBaselinePrefix(task.id);
                this.selectedId = realId;
                const row = this.tasks().find((t) => t.id === realId) ?? null;
                this.selectedRow = row;
                selectBar(this.ganttHost.nativeElement, realId);
            },
            on_date_change: (task, start, end) => {
                const realId = stripBaselinePrefix(task.id);
                if (isBaselineTask(task.id)) return;
                const { start: ns, end: ne } = normalizeToWorkingDays(start, end, new Set(this.workingDays()));
                this.store.setDates(realId, isoDate(ns), isoDate(ne));
            },
            on_progress_change: (task, progress) => {
                const realId = stripBaselinePrefix(task.id);
                if (isBaselineTask(task.id)) return;
                this.store.setProgress(realId, progress);
            }
        };
    }

    // --- Template helpers ---

    isProjectRow(row: GanttTask): boolean {
        return !row.parentId;
    }

    isJalonRow(row: GanttTask): boolean {
        if (this.isProjectRow(row)) return false;
        // Jalons are 0-duration tasks in our demo.
        return calendarDaysBetween(row.start, row.end) === 0;
    }

    treeIndentPx(row: GanttTask): number {
        return row.parentId ? 18 : 0;
    }

    getDuration(row: GanttTask): string {
        const days = this.durationDays(row.start, row.end);
        return days === 1 ? '1 day' : `${days} days`;
    }

    durationDays(startIso: string, endIso: string): number {
        const set = new Set(this.workingDays());
        // If user selects nothing, fall back to calendar days.
        if (set.size === 0) return calendarDaysBetween(startIso, endIso);
        return workingDaysBetweenCustom(startIso, endIso, set);
    }

    get workingDaysModel(): number[] {
        return this.workingDays();
    }
    set workingDaysModel(v: number[]) {
        const nextArr = Array.isArray(v) ? v : [];
        const prevSet = new Set(this.workingDays());
        const nextSet = new Set(nextArr);
        this.workingDays.set(nextArr);
        this.rescheduleAllTasks(prevSet, nextSet);
    }

    get markNonWorkingDaysModel(): boolean {
        return this.markNonWorkingDays();
    }
    set markNonWorkingDaysModel(v: boolean) {
        this.markNonWorkingDays.set(!!v);
    }

    get gridLinesModeModel(): GridLinesMode {
        return this.gridLinesMode();
    }
    set gridLinesModeModel(v: GridLinesMode) {
        this.gridLinesMode.set(v ?? 'both');
    }

    private rescheduleAllTasks(oldWorking: Set<number>, newWorking: Set<number>): void {
        // Avoid loops: rescheduling updates tasks -> triggers effects.
        if (this.rescheduling) return;
        // If newWorking is empty, we keep existing dates (calendar mode).
        if (!newWorking || newWorking.size === 0) return;

        const all = this.tasks();
        if (!all.length) return;

        this.rescheduling = true;
        try {
            const next = all.map((t) => {
                const duration =
                    oldWorking && oldWorking.size > 0
                        ? workingDaysBetweenCustom(t.start, t.end, oldWorking)
                        : calendarDaysBetween(t.start, t.end);

                const startDate = nextWorkingDay(new Date(t.start), newWorking);
                const endDate = duration === 0 ? startDate : addWorkingDaysExclusive(startDate, duration, newWorking);

                const ns = isoDate(startDate);
                const ne = isoDate(endDate);
                if (ns === t.start && ne === t.end) return t;
                return { ...t, start: ns, end: ne };
            });

            this.store.replaceAll(next);
        } finally {
            this.rescheduling = false;
        }
    }

    formatDate(iso: string): string {
        const d = new Date(iso);
        return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
    }

    formatDeps(deps: string[]): string {
        if (!deps || deps.length === 0) return '';
        return deps.map((d) => `${d}FS`).join(',');
    }

    // setViewMode removed from UI (Week-only), but kept if you later re-add toggles.
    setViewMode(mode: ViewMode): void {
        this.viewMode.set(mode);
    }


    toggleGanttLabelMode(): void {
        this.showResourceLabel.update((v) => !v);
    }

    addTask(): void {
        const t = this.store.addNew();
        this.selectedId = t.id;
        this.selectedRow = t;
    }

    deleteSelected(): void {
        if (!this.selectedId) return;
        this.store.remove(this.selectedId);
        this.selectedId = null;
        this.selectedRow = null;
    }

    onSelectRow(): void {
        this.selectedId = this.selectedRow?.id ?? null;
        if (this.selectedId) {
            selectBar(this.ganttHost.nativeElement, this.selectedId);
        }
    }

    commitRow(row: GanttTask): void {
        const normalized: GanttTask = {
            ...row,
            progress: Number(row.progress ?? 0),
            dependencies: Array.isArray(row.dependencies) ? row.dependencies : [],
            resources: Array.isArray(row.resources) ? row.resources : []
        };
        this.store.upsert(normalized);
    }

    commitDeps(id: string, value: string): void {
        const raw = (value ?? '').replace(/FS|SS|FF|SF/gi, '');
        const deps = raw.split(',').map((s) => s.trim()).filter(Boolean);
        this.store.setDependencies(id, deps);
    }

    formatResources(resources?: string[]): string {
        if (!Array.isArray(resources) || resources.length === 0) return '';
        return resources.join(', ');
    }

    commitResources(row: GanttTask, value: string): void {
        const raw = (value ?? '').trim();
        const resources = raw
            ? raw
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
            : [];

        const normalized: GanttTask = {
            ...row,
            resources,
            progress: Number(row.progress ?? 0),
            dependencies: Array.isArray(row.dependencies) ? row.dependencies : []
        };
        this.store.upsert(normalized);
    }

    async exportPng(): Promise<void> {
        const node = this.ganttHost.nativeElement;
        const dataUrl = await toPng(node, { cacheBust: true, pixelRatio: 2 });
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = 'gantt.png';
        a.click();
    }
}

// --- Helpers ---

function selectBar(host: HTMLElement, id: string): void {
    const wrappers = Array.from(host.querySelectorAll<HTMLElement>('.bar-wrapper'));
    for (const w of wrappers) {
        w.classList.remove('active');
        const bar = w.querySelector<SVGRectElement>('rect.bar');
        if (bar) {
            bar.style.stroke = '';
            bar.style.strokeWidth = '';
        }
    }

    const direct = host.querySelector<HTMLElement>(`.bar-wrapper[data-id="${cssEscape(id)}"]`);
    if (direct) {
        direct.classList.add('active');
        const bar = direct.querySelector<SVGRectElement>('rect.bar');
        if (bar) {
            bar.style.stroke = '#3b82f6';
            bar.style.strokeWidth = '2px';
        }
        return;
    }
    const baseline = host.querySelector<HTMLElement>(`.bar-wrapper[data-id="__baseline__${cssEscape(id)}"]`);
    if (baseline) {
        baseline.classList.add('active');
        const bar = baseline.querySelector<SVGRectElement>('rect.bar');
        if (bar) {
            bar.style.stroke = '#3b82f6';
            bar.style.strokeWidth = '2px';
        }
    }
}

function cssEscape(value: string): string {
    return value.replaceAll('"', '\\"');
}

function getGanttScrollOffsetPx(opts: FrappeGanttOptions): number {
    const header = opts.header_height ?? 50;
    const pad = opts.padding ?? 18;
    // Frappe grid rows start at header_height + padding/2
    // (see make_grid_rows: row_y = header_height + padding/2)
    return header + pad / 2;
}

function wireVerticalScrollSync(gridShell: HTMLElement, ganttHost: HTMLElement, ganttOffsetPx: number): void {
    const gridBody = gridShell.querySelector<HTMLElement>('.p-datatable-scrollable-body');
    const ganttContainer = ganttHost.querySelector<HTMLElement>('.gantt-container');
    if (!gridBody || !ganttContainer) return;

    let syncing = false;

    const syncFromGrid = () => {
        if (syncing) return;
        syncing = true;
        ganttContainer.scrollTop = gridBody.scrollTop + ganttOffsetPx;
        syncing = false;
    };

    const syncFromGantt = () => {
        if (syncing) return;
        syncing = true;
        gridBody.scrollTop = Math.max(0, ganttContainer.scrollTop - ganttOffsetPx);
        syncing = false;
    };

    syncFromGrid();
    gridBody.addEventListener('scroll', syncFromGrid, { passive: true });
    ganttContainer.addEventListener('scroll', syncFromGantt, { passive: true });
}

function toFrappeTask(t: GanttTask, showResourcesLabel: boolean): FrappeTask {
    const resources = Array.isArray(t.resources) ? t.resources : [];
    const displayName = showResourcesLabel ? (resources.length ? resources.join(', ') : t.name) : t.name;

    return {
        id: t.id,
        name: displayName,
        taskName: t.name,
        resourceNames: resources,
        // If planned fields are missing (e.g. newly added tasks), fall back to actual dates
        // so the tooltip still shows them.
        plannedStart: t.plannedStart ?? t.start,
        plannedEnd: t.plannedEnd ?? t.end,
        start: t.start,
        end: t.end,
        progress: Math.min(100, Math.max(0, Number(t.progress ?? 0))),
        dependencies: t.dependencies.length ? t.dependencies.join(',') : undefined,
        custom_class: t.customClass
    };
}

function isoDate(d: Date): string {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function createBaselineTasks(tasks: GanttTask[]): GanttTask[] {
    return tasks
        .filter((t) => t.plannedStart && t.plannedEnd)
        .map((t) => ({
            ...t,
            id: `__baseline__${t.id}`,
            name: `${t.name} (baseline)`,
            start: t.plannedStart!,
            end: t.plannedEnd!,
            progress: 0,
            dependencies: [],
            assignees: [],
            customClass: 'baseline'
        }));
}

function isBaselineTask(id: string): boolean {
    return id.startsWith('__baseline__');
}

function stripBaselinePrefix(id: string): string {
    return isBaselineTask(id) ? id.replace('__baseline__', '') : id;
}

function markCriticalPath(tasks: GanttTask[]): GanttTask[] {
    const critical = computeCriticalPath(tasks);
    return tasks.map((t) => {
        const isProject = !t.parentId;
        if (critical.has(t.id)) return { ...t, customClass: 'critical' };
        return { ...t, customClass: isProject ? 'project-grey' : undefined };
    });
}

function computeCriticalPath(tasks: GanttTask[]): Set<string> {
    const byId = new Map(tasks.map((t) => [t.id, t]));
    const duration = (t: GanttTask): number => {
        const s = new Date(t.start).getTime();
        const e = new Date(t.end).getTime();
        const days = Math.max(0, Math.round((e - s) / (24 * 3600 * 1000)));
        return Math.max(1, days);
    };

    const preds = new Map<string, string[]>();
    for (const t of tasks) {
        preds.set(t.id, (t.dependencies ?? []).filter((d) => byId.has(d)));
    }

    const visiting = new Set<string>();
    const memoLen = new Map<string, number>();
    const parent = new Map<string, string | null>();

    const dfs = (id: string): number => {
        if (memoLen.has(id)) return memoLen.get(id)!;
        if (visiting.has(id)) return 0;
        visiting.add(id);
        let best = 0;
        let bestPred: string | null = null;
        for (const p of preds.get(id) ?? []) {
            const len = dfs(p);
            if (len > best) {
                best = len;
                bestPred = p;
            }
        }
        visiting.delete(id);
        parent.set(id, bestPred);
        const total = best + duration(byId.get(id)!);
        memoLen.set(id, total);
        return total;
    };

    let endId: string | null = null;
    let bestLen = -1;
    for (const t of tasks) {
        const len = dfs(t.id);
        if (len > bestLen) {
            bestLen = len;
            endId = t.id;
        }
    }

    const path = new Set<string>();
    let cur = endId;
    while (cur) {
        path.add(cur);
        cur = parent.get(cur) ?? null;
    }
    return path;
}

function moveTaskLabelsLeftOfBars(host: HTMLElement): void {
    const wrappers = Array.from(host.querySelectorAll<SVGGElement>('.bar-wrapper'));
    for (const w of wrappers) {
        const bar = w.querySelector<SVGRectElement>('rect.bar');
        const label = w.querySelector<SVGTextElement>('text.bar-label');
        if (!bar || !label) continue;

        const x = Number(bar.getAttribute('x') ?? '0');
        const newX = x - 8;
        label.setAttribute('x', String(newX));
        label.setAttribute('text-anchor', 'end');
        label.classList.add('bar-label-outside');
    }
}

function renderJalonRombusMarkers(host: HTMLElement, renderedTasks: FrappeTask[]): void {
    // Remove old markers (rerenders happen via Angular effects).
    const svg = host.querySelector<SVGSVGElement>('svg.gantt');
    if (!svg) return;

    svg.querySelectorAll<SVGElement>('.jalon-marker').forEach((el) => el.remove());

    const byId = new Map<string, FrappeTask>(renderedTasks.map((t) => [t.id, t]));
    const wrappers = Array.from(host.querySelectorAll<SVGGElement>('.bar-wrapper'));

    for (const w of wrappers) {
        const id = w.getAttribute('data-id') ?? '';
        // Skip baseline duplicates so baseline bars remain intact.
        if (id.startsWith('__baseline__')) continue;
        const task = byId.get(id);
        if (!task) continue;

        const s = new Date(task.start).getTime();
        const e = new Date(task.end).getTime();
        if (!Number.isFinite(s) || !Number.isFinite(e)) continue;

        // Jalons are 0-duration tasks (start == end).
        if (s !== e) continue;

        const barRect = w.querySelector<SVGRectElement>('rect.bar');
        if (!barRect) continue;

        const x = Number(barRect.getAttribute('x') ?? '0');
        const y = Number(barRect.getAttribute('y') ?? '0');
        const width = Number(barRect.getAttribute('width') ?? '0');
        const height = Number(barRect.getAttribute('height') ?? '0');

        const cx = x + width / 2; // width can be 0, center stays at x.
        const cy = y + height / 2;

        const half = Math.max(4, Math.min(10, height * 0.35));

        const points = [
            `${cx},${cy - half}`,
            `${cx + half},${cy}`,
            `${cx},${cy + half}`,
            `${cx - half},${cy}`
        ].join(' ');

        const diamond = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        diamond.setAttribute('class', 'jalon-marker');
        diamond.setAttribute('points', points);
        diamond.style.pointerEvents = 'none';

        // Hide the underlying rect bar so the diamond is the visible marker.
        barRect.style.opacity = '0';

        w.appendChild(diamond);
    }
}

function bringBarsToFront(host: HTMLElement): void {
    const svg = host.querySelector<SVGSVGElement>('svg.gantt');
    if (!svg) return;

    // Make bars/jalon markers render above horizontal row separators.
    const wrappers = Array.from(svg.querySelectorAll<SVGGElement>('.bar-wrapper'));
    for (const w of wrappers) svg.appendChild(w);
}

function fixSvgBackground(host: HTMLElement): void {
    const svg = host.querySelector<SVGSVGElement>('svg.gantt');
    if (svg) {
        svg.style.background = 'var(--surface-card, #ffffff)';
    }
    const bg = host.querySelector<SVGRectElement>('.grid-background');
    if (bg) {
        bg.setAttribute('fill', '#ffffff');
    }
}

function addDateTooltips(host: HTMLElement, gantt: any): void {
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const lowerTexts = Array.from(host.querySelectorAll<SVGTextElement>('.lower-text'));
    const dates: Date[] = Array.isArray(gantt?.dates) ? gantt.dates : [];

    for (let i = 0; i < lowerTexts.length && i < dates.length; i++) {
        const el = lowerTexts[i];
        const d = dates[i];
        if (!(d instanceof Date) || isNaN(d.getTime())) continue;

        const tooltip = `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
        el.querySelectorAll('title').forEach((t) => t.remove());
        const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        title.textContent = tooltip;
        el.appendChild(title);
        el.style.cursor = 'pointer';
    }
}

function enableTimelineHoverTooltip(host: HTMLElement, gantt: any): void {
    const svg = host.querySelector<SVGSVGElement>('svg.gantt');
    if (!svg || !gantt) return;

    // Reuse existing tooltip if any (rerenders happen).
    let tip = host.querySelector<HTMLDivElement>('.timeline-hover-tip');
    if (!tip) {
        tip = document.createElement('div');
        tip.className = 'timeline-hover-tip';
        host.appendChild(tip);
    }

    const hide = () => {
        if (!tip) return;
        tip.style.opacity = '0';
    };

    const showAt = (clientX: number, clientY: number, text: string) => {
        if (!tip) return;
        tip.textContent = text;
        const hostRect = host.getBoundingClientRect();
        const x = clientX - hostRect.left + 12;
        const y = clientY - hostRect.top + 12;
        tip.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
        tip.style.opacity = '1';
    };

    const fmt = (d: Date): string => {
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
    };

    const onMove = (ev: MouseEvent) => {
        const rect = svg.getBoundingClientRect();
        const x = ev.clientX - rect.left;
        const y = ev.clientY - rect.top;

        // Only when hovering inside the header/timeline area.
        const headerHeight = Number(gantt?.options?.header_height ?? 50);
        if (y < 0 || y > headerHeight) return hide();

        const colW = Number(gantt?.options?.column_width ?? 38);
        const stepHours = Number(gantt?.options?.step ?? 24); // hours per column
        const start: Date | null = gantt?.gantt_start ?? null;
        if (!start || !Number.isFinite(start.getTime?.() ? start.getTime() : NaN)) return hide();

        const units = x / colW;
        const hours = units * stepHours;
        const d = new Date(start.getTime() + hours * 3600 * 1000);
        showAt(ev.clientX, ev.clientY, fmt(d));
    };

    // Ensure we don't accumulate listeners across rerenders.
    (host as any).__timelineTipCleanup?.();
    const onLeave = () => hide();
    svg.addEventListener('mousemove', onMove, { passive: true });
    svg.addEventListener('mouseleave', onLeave, { passive: true });
    (host as any).__timelineTipCleanup = () => {
        svg.removeEventListener('mousemove', onMove);
        svg.removeEventListener('mouseleave', onLeave);
    };
}

function syncVisibleScrollToTasks(host: HTMLElement): void {
    const container = host.querySelector<HTMLElement>('.gantt-container');
    const firstBar = host.querySelector<SVGRectElement>('.bar-wrapper rect.bar');
    if (!container || !firstBar) return;

    const x = Number(firstBar.getAttribute('x') ?? '0');
    const target = Math.max(0, x - 80);

    const apply = () => {
        container.scrollLeft = target;
    };

    requestAnimationFrame(() => {
        apply();
        requestAnimationFrame(apply);
    });
}

function calendarDaysBetween(startIso: string, endIso: string): number {
    const s = new Date(startIso).getTime();
    const e = new Date(endIso).getTime();
    return Math.max(0, Math.round((e - s) / (24 * 3600 * 1000)));
}

function workingDaysBetween(startIso: string, endIso: string): number {
    const s = new Date(startIso);
    const e = new Date(endIso);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 0;

    // Count weekdays in [start, end) (end is exclusive) to match bar length.
    let count = 0;
    const cur = new Date(s.getFullYear(), s.getMonth(), s.getDate());
    const end = new Date(e.getFullYear(), e.getMonth(), e.getDate());
    while (cur < end) {
        const d = cur.getDay(); // 0..6
        if (d !== 0 && d !== 6) count++;
        cur.setDate(cur.getDate() + 1);
    }
    return Math.max(0, count);
}

function renderWeekHeader(host: HTMLElement, gantt: any): void {
    const svg = host.querySelector<SVGSVGElement>('svg.gantt');
    if (!svg || !gantt) return;

    const lower = Array.from(host.querySelectorAll<SVGTextElement>('.lower-text'));
    if (!lower.length) return;

    const dates: Date[] = Array.isArray(gantt.dates) ? gantt.dates : [];
    if (!dates.length) return;

    svg.querySelectorAll<SVGElement>('.day-header-box, .full-date-top').forEach((el) => el.remove());
    host.querySelectorAll<SVGTextElement>('.upper-text').forEach((el) => {
        el.style.display = 'none';
    });

    const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    for (let i = 0; i < lower.length && i < dates.length; i++) {
        const d = dates[i];
        if (!(d instanceof Date) || isNaN(d.getTime())) continue;
        const label = lower[i];
        label.textContent = DOW[d.getDay()] ?? '';
        label.setAttribute('y', '42');

        const bbox = label.getBBox();
        const padX = 6;
        const padY = 3;
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('class', 'day-header-box');
        rect.setAttribute('x', String(bbox.x - padX));
        rect.setAttribute('y', String(bbox.y - padY));
        rect.setAttribute('width', String(bbox.width + padX * 2));
        rect.setAttribute('height', String(bbox.height + padY * 2));
        rect.setAttribute('rx', '4');
        rect.setAttribute('ry', '4');
        rect.setAttribute('fill', '#ffffff');
        rect.setAttribute('stroke', '#d1d5db');
        rect.setAttribute('stroke-width', '1');
        rect.style.pointerEvents = 'none';
        label.parentElement?.insertBefore(rect, label);

        if (d.getDay() === 0) {
            const full = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            full.setAttribute('class', 'full-date-top');
            full.setAttribute('x', label.getAttribute('x') ?? '0');
            full.setAttribute('y', '16');
            full.setAttribute('text-anchor', 'start');
            full.textContent = `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}, ${d.getFullYear()}`;
            svg.appendChild(full);
        }
    }
}

function workingDaysBetweenCustom(startIso: string, endIso: string, workingDays: Set<number>): number {
    const s = new Date(startIso);
    const e = new Date(endIso);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 0;

    // Count days in [start, end) to match bar length.
    let count = 0;
    const cur = new Date(s.getFullYear(), s.getMonth(), s.getDate());
    const end = new Date(e.getFullYear(), e.getMonth(), e.getDate());
    while (cur < end) {
        if (workingDays.has(cur.getDay())) count++;
        cur.setDate(cur.getDate() + 1);
    }
    return Math.max(0, count);
}

function nextWorkingDay(d: Date, workingDays: Set<number>): Date {
    const cur = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    for (let i = 0; i < 14; i++) {
        if (workingDays.has(cur.getDay())) return cur;
        cur.setDate(cur.getDate() + 1);
    }
    return cur;
}

function normalizeToWorkingDays(start: Date, end: Date, workingDays: Set<number>): { start: Date; end: Date } {
    // If no working days selected, keep as-is.
    if (!workingDays || workingDays.size === 0) return { start, end };

    const s = nextWorkingDay(start, workingDays);
    // Keep jalons (0 duration) as same day.
    const isJalon = start.getTime() === end.getTime();
    if (isJalon) return { start: s, end: s };

    const e = nextWorkingDay(end, workingDays);
    // Ensure end is not before start.
    if (e.getTime() < s.getTime()) return { start: s, end: s };
    return { start: s, end: e };
}

function addWorkingDaysExclusive(start: Date, count: number, workingDays: Set<number>): Date {
    // Returns an "end" date such that there are `count` working days in [start, end).
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    let remaining = Math.max(0, Math.floor(count));
    while (remaining > 0) {
        if (workingDays.has(cur.getDay())) remaining--;
        cur.setDate(cur.getDate() + 1);
    }
    return cur;
}

function renderNonWorkingDayBands(host: HTMLElement, gantt: any, workingDays: Set<number>, enabled: boolean): void {
    const svg = host.querySelector<SVGSVGElement>('svg.gantt');
    if (!svg || !gantt) return;

    svg.querySelectorAll<SVGElement>('.nonworking-band').forEach((el) => el.remove());
    const lower = Array.from(host.querySelectorAll<SVGTextElement>('.lower-text'));
    const dates: Date[] = Array.isArray(gantt.dates) ? gantt.dates : [];

    // Restore header opacity
    for (const l of lower) l.style.opacity = '';

    if (!enabled) return;

    const colW = Number(gantt?.options?.column_width ?? 38);
    const pad = Number(gantt?.options?.padding ?? 18);
    const headerH = Number(gantt?.options?.header_height ?? 58);
    const svgBox = svg.getBBox();
    const height = Math.max(0, svgBox.height - headerH);

    for (let i = 0; i < dates.length; i++) {
        const d = dates[i];
        if (!(d instanceof Date) || isNaN(d.getTime())) continue;
        if (workingDays.has(d.getDay())) continue;

        const x = pad + i * colW;
        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('class', 'nonworking-band');
        rect.setAttribute('x', String(x));
        rect.setAttribute('y', String(headerH));
        rect.setAttribute('width', String(colW));
        rect.setAttribute('height', String(height));
        rect.setAttribute('fill', 'rgba(148, 163, 184, 0.18)');
        rect.style.pointerEvents = 'none';

        // Put bands UNDER grid lines/bars (so they don't hide vertical lines).
        const grid = svg.querySelector<SVGElement>('.grid');
        if (grid) {
            grid.insertBefore(rect, grid.firstChild);
        } else {
            svg.insertBefore(rect, svg.firstChild);
        }

        // Fade the header label for non-working day.
        const label = lower[i];
        if (label) label.style.opacity = '0.35';
    }
}

function applyGridLinesMode(host: HTMLElement, mode: GridLinesMode): void {
    host.classList.remove('grid-lines-both', 'grid-lines-vertical', 'grid-lines-horizontal', 'grid-lines-none');
    switch (mode) {
        case 'vertical':
            host.classList.add('grid-lines-vertical');
            break;
        case 'horizontal':
            host.classList.add('grid-lines-horizontal');
            break;
        case 'none':
            host.classList.add('grid-lines-none');
            break;
        case 'both':
        default:
            host.classList.add('grid-lines-both');
            break;
    }
}

function escapeHtml(input: string): string {
    return (input ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}
