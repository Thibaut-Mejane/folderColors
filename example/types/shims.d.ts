// Minimal stand-ins for the dependencies, so the example shows no errors without `npm install`.
declare module 'react' {
  export type ReactNode = any;
  export interface ButtonHTMLAttributes<T> {
    className?: string;
    disabled?: boolean;
    children?: ReactNode;
    onClick?: (event: any) => void;
  }
  export function useState<S>(initial: S | (() => S)): [S, (value: S | ((prev: S) => S)) => void];
  export function useEffect(effect: () => unknown, deps?: unknown[]): void;
  export function useMemo<T>(factory: () => T, deps: unknown[]): T;
  export function useCallback<T extends (...args: any[]) => any>(fn: T, deps: unknown[]): T;
  export function createElement(type: any, props?: any, ...children: any[]): any;
}
declare module 'react-dom/client';
declare module 'react-native';
declare module 'bullmq';

declare namespace JSX {
  interface IntrinsicElements {
    [name: string]: any;
  }
  interface IntrinsicAttributes {
    key?: string | number;
  }
  interface ElementChildrenAttribute {
    children: {};
  }
}

declare const process: { env: Record<string, string | undefined> };
declare const console: { error(...args: unknown[]): void; log(...args: unknown[]): void };
