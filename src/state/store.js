import { home } from '../config.js';

let state = {active:home, online:navigator.onLine, source:null, theme:'light', datasets:{}, filters:{}};
const listeners = new Set();
export const store = {
    get: () => state,
    set(patch) {
        state = {...state,...patch};
        for (const listener of listeners) listener(state);
    },
    subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
    }
};
