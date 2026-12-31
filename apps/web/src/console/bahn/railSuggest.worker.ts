import { solve, type SuggestJob } from './railSuggest';

self.onmessage = (e: MessageEvent<SuggestJob>) => self.postMessage(solve(e.data));
