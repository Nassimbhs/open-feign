import { Injectable, signal } from '@angular/core';
import { GanttTask } from './models/gantt-task.model';

function isoDate(d: Date): string {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function addDays(iso: string, days: number): string {
    const d = new Date(iso);
    d.setDate(d.getDate() + days);
    return isoDate(d);
}

@Injectable({ providedIn: 'root' })
export class GanttStoreService {
    readonly tasks = signal<GanttTask[]>(createDemoTasks());

    upsert(task: GanttTask): void {
        this.tasks.update((arr) => {
            const idx = arr.findIndex((t) => t.id === task.id);
            if (idx === -1) return [...arr, task];
            const next = [...arr];
            next[idx] = task;
            return next;
        });
    }

    remove(id: string): void {
        this.tasks.update((arr) => arr.filter((t) => t.id !== id).map((t) => ({ ...t, dependencies: t.dependencies.filter((d) => d !== id) })));
    }

    setDependencies(id: string, deps: string[]): void {
        this.tasks.update((arr) => arr.map((t) => (t.id === id ? { ...t, dependencies: deps } : t)));
    }

    setDates(id: string, start: string, end: string): void {
        this.tasks.update((arr) => arr.map((t) => (t.id === id ? { ...t, start, end } : t)));
    }

    setProgress(id: string, progress: number): void {
        const clamped = Math.min(100, Math.max(0, Math.round(progress)));
        this.tasks.update((arr) => arr.map((t) => (t.id === id ? { ...t, progress: clamped } : t)));
    }

    addNew(): GanttTask {
        const nextId = String(Math.max(0, ...this.tasks().map((t) => Number(t.id)).filter((n) => Number.isFinite(n))) + 1);
        const today = isoDate(new Date());
        const start = today;
        const end = addDays(today, 3);
        const plannedStart = addDays(start, -1);
        const plannedEnd = addDays(plannedStart, 3);
        const task: GanttTask = {
            id: nextId,
            name: `Task ${nextId}`,
            start,
            end,
            progress: 0,
            dependencies: [],
            resources: [],
            plannedStart,
            plannedEnd
        };
        this.upsert(task);
        return task;
    }

    replaceAll(next: GanttTask[]): void {
        this.tasks.set(Array.isArray(next) ? next : []);
    }
}

function createDemoTasks(): GanttTask[] {
    const base = '2026-04-02';
    const t = (
        id: string,
        name: string,
        startOffset: number,
        duration: number,
        progress: number,
        deps: string[] = [],
        parentId?: string,
        resources: string[] = []
    ): GanttTask => {
        const start = addDays(base, startOffset);
        const end = addDays(start, duration);
        const plannedStartDate = addDays(start, -1);
        const plannedEndDate = addDays(plannedStartDate, duration);
        return {
            id,
            name,
            start,
            end,
            progress,
            dependencies: deps,
            parentId,
            resources,
            plannedStart: plannedStartDate,
            plannedEnd: plannedEndDate
        };
    };

    return [
        // ===== Projects =====
        t('p1', 'Product concept', 0, 13, 34, [], undefined, ['R&D Team']),
        t('p2', 'Product design and development', 15, 19, 31, [], undefined, ['Engineering Team']),

        // ===== Project p1: tasks =====
        t('1', 'Define the product usage', 0, 1, 30, [], 'p1', ['Alice']),
        t('2', 'Define the target audience', 0, 2, 40, [], 'p1', ['Bob']),
        t('4', 'Prepare product sketch and notes', 1, 2, 30, ['1'], 'p1', ['Alice', 'Bob']),
        // Jalón under the project (0 duration)
        t('5', 'Concept approval (milestone)', 2, 0, 0, ['2', '4'], 'p1', ['R&D Team']),
        t('6', 'Market research', 5, 8, 25, ['5'], 'p1', ['Claire']),

        // ===== Project p2: tasks =====
        t('13', 'Functionality design', 15, 4, 30, [], 'p2', ['Dan']),
        t('14', 'Quality design', 15, 3, 40, [], 'p2', ['Eva']),
        t('15', 'Define reliability', 20, 4, 30, ['14'], 'p2', ['Dan']),
        // Jalón under the project (0 duration)
        t('16', 'Identifying raw materials (milestone)', 20, 0, 0, ['14'], 'p2', ['Engineering Team']),
        t('17', 'Define cost plan', 22, 3, 35, ['16'], 'p2', ['FinOps']),
        t('18', 'Estimate manufacturing cost', 22, 3, 40, ['16'], 'p2', ['FinOps']),
    ];
}
