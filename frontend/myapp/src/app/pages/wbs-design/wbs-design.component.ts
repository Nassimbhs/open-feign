import { CommonModule } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TreeNode } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextModule } from 'primeng/inputtext';
import { OrganizationChartModule } from 'primeng/organizationchart';

type WbsType = 'project' | 'phase' | 'workPackage';

type WbsNodeData = {
    id: string;
    name: string;
    type: WbsType;
};

@Component({
    selector: 'app-wbs-design',
    standalone: true,
    imports: [CommonModule, FormsModule, ButtonModule, DialogModule, DropdownModule, InputTextModule, OrganizationChartModule],
    templateUrl: './wbs-design.component.html',
    styleUrl: './wbs-design.component.scss'
})
export class WbsDesignComponent {
    private nextId = 100;

    readonly nodes = signal<TreeNode<WbsNodeData>[]>([
        {
            key: '1',
            label: 'New Product Launch',
            expanded: true,
            data: { id: '1', name: 'New Product Launch', type: 'project' },
            children: [
                {
                    key: '11',
                    label: 'Initiation Phase',
                    expanded: true,
                    data: { id: '11', name: 'Initiation Phase', type: 'phase' },
                    children: [
                        { key: '111', label: 'Requirements Workshop', data: { id: '111', name: 'Requirements Workshop', type: 'workPackage' } },
                        { key: '112', label: 'Stakeholder Mapping', data: { id: '112', name: 'Stakeholder Mapping', type: 'workPackage' } }
                    ]
                },
                {
                    key: '12',
                    label: 'Execution Phase',
                    expanded: true,
                    data: { id: '12', name: 'Execution Phase', type: 'phase' },
                    children: [
                        { key: '121', label: 'UI Development', data: { id: '121', name: 'UI Development', type: 'workPackage' } },
                        { key: '122', label: 'Backend Integration', data: { id: '122', name: 'Backend Integration', type: 'workPackage' } }
                    ]
                }
            ]
        }
    ]);

    readonly showAddDialog = signal(false);
    readonly newWorkPackageName = signal('');
    readonly selectedPhaseKey = signal<string | null>(null);

    readonly phaseOptions = computed(() => {
        const options: Array<{ label: string; value: string }> = [];
        for (const root of this.nodes()) {
            for (const child of root.children ?? []) {
                if (child.data?.type === 'phase' && child.key) {
                    options.push({ label: child.label ?? child.data.name, value: child.key });
                }
            }
        }
        return options;
    });

    expandAll(): void {
        const next = structuredClone(this.nodes());
        for (const n of next) setExpandedRecursive(n, true);
        this.nodes.set(next);
    }

    collapseAll(): void {
        const next = structuredClone(this.nodes());
        for (const n of next) {
            // keep root visible/open while collapsing descendants
            n.expanded = true;
            for (const c of n.children ?? []) setExpandedRecursive(c, false);
        }
        this.nodes.set(next);
    }

    toggleNode(nodeKey: string): void {
        const next = structuredClone(this.nodes());
        const node = findNodeByKey(next, nodeKey);
        if (!node || !(node.children && node.children.length)) return;
        node.expanded = !node.expanded;
        this.nodes.set(next);
    }

    openAddDialog(): void {
        this.selectedPhaseKey.set(this.phaseOptions()[0]?.value ?? null);
        this.newWorkPackageName.set('');
        this.showAddDialog.set(true);
    }

    closeAddDialog(): void {
        this.showAddDialog.set(false);
    }

    addWorkPackage(): void {
        const phaseKey = this.selectedPhaseKey();
        const name = this.newWorkPackageName().trim();
        if (!phaseKey || !name) return;

        const next = structuredClone(this.nodes());
        const phaseNode = findNodeByKey(next, phaseKey);
        if (!phaseNode) return;

        const id = String(this.nextId++);
        const wp: TreeNode<WbsNodeData> = {
            key: id,
            label: name,
            data: { id, name, type: 'workPackage' }
        };

        if (!phaseNode.children) phaseNode.children = [];
        phaseNode.children.push(wp);
        phaseNode.expanded = true;

        this.nodes.set(next);
        this.showAddDialog.set(false);
    }
}

function findNodeByKey(nodes: TreeNode<WbsNodeData>[], key: string): TreeNode<WbsNodeData> | null {
    for (const n of nodes) {
        if (n.key === key) return n;
        const childMatch = findNodeByKey(n.children ?? [], key);
        if (childMatch) return childMatch;
    }
    return null;
}

function setExpandedRecursive(node: TreeNode<WbsNodeData>, expanded: boolean): void {
    node.expanded = expanded;
    for (const c of node.children ?? []) setExpandedRecursive(c, expanded);
}

