declare module "@vendetta/plugin" {
    export const storage: Record<string, any>;
    export const id: string;
    export const manifest: Record<string, any>;
}

declare module "@vendetta/storage" {
    export function useProxy<T>(storage: T): T;
}

declare module "@vendetta/metro" {
    export function findByProps(...props: string[]): any;
    export function findByName(name: string, defaultExport?: boolean): any;
    export function findByStoreName(name: string): any;
    export function find(filter: (m: any) => boolean): any;
}

declare module "@vendetta/metro/common" {
    export const React: any;
    export const ReactNative: any;
    export const FluxDispatcher: {
        dispatch(payload: Record<string, any>): void;
        subscribe(event: string, callback: (payload: any) => void): void;
        unsubscribe(event: string, callback: (payload: any) => void): void;
    };
    export const constants: Record<string, any>;
    export const i18n: Record<string, any>;
}

declare module "@vendetta/patcher" {
    export function before(
        funcName: string,
        parent: any,
        callback: (args: any[]) => any
    ): () => void;
    export function after(
        funcName: string,
        parent: any,
        callback: (args: any[], res: any) => any
    ): () => void;
    export function instead(
        funcName: string,
        parent: any,
        callback: (args: any[], origFunc: (...args: any[]) => any) => any
    ): () => void;
}

declare module "@vendetta/utils" {
    export function findInReactTree(tree: any, filter: (node: any) => boolean): any;
    export function findInTree(tree: any, filter: (node: any) => boolean, opts?: any): any;
}

declare module "@vendetta/ui/assets" {
    export function getAssetIDByName(name: string): number;
}

declare module "@vendetta/ui/toasts" {
    export function showToast(content: string, source?: number): void;
}

declare module "@vendetta/ui/components" {
    export const Forms: {
        FormRow: any;
        FormSwitchRow: any;
        FormSection: any;
        FormDivider: any;
        FormInput: any;
        FormText: any;
    };
    export const General: {
        ScrollView: any;
        View: any;
        Text: any;
        TouchableOpacity: any;
    };
}

declare module "react" {
    const React: any;
    export default React;
    export const useState: any;
    export const useEffect: any;
    export const useMemo: any;
    export const useCallback: any;
    export const createElement: any;
    export const Fragment: any;
}

declare module "react-native" {
    export const View: any;
    export const Text: any;
    export const TextInput: any;
    export const ScrollView: any;
    export const TouchableOpacity: any;
    export const Switch: any;
    export const StyleSheet: any;
    export const Alert: any;
}
