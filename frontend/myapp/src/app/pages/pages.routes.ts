import { Routes } from '@angular/router';
import { Documentation } from './documentation/documentation';
import { Crud } from './crud/crud';
import { Empty } from './empty/empty';
import { GanttComponent } from './gantt/gantt.component';
import { WbsDesignComponent } from './wbs-design/wbs-design.component';

export default [
    { path: 'documentation', component: Documentation },
    { path: 'gantt', component: GanttComponent },
    { path: 'wbs-design', component: WbsDesignComponent },
    { path: 'crud', component: Crud },
    { path: 'empty', component: Empty },
    { path: '**', redirectTo: '/notfound' }
] as Routes;
