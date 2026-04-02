declare module 'frappe-gantt' {
    const Gantt: any;
    export default Gantt;
}

declare module 'html-to-image' {
    export const toPng: (node: HTMLElement, options?: any) => Promise<string>;
}

