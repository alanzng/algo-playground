import type { Algorithm } from '../core/types';
import { binarySearch } from './binarySearch';
import { twoPointers } from './twoPointers';
import { slidingWindow } from './slidingWindow';
import { bubbleSort } from './bubbleSort';
import { insertionSort } from './insertionSort';
import { mergeSort } from './mergeSort';
import { quickSort } from './quickSort';
import { bfsGrid } from './bfsGrid';
import { dfsIslands } from './dfsIslands';
import { houseRobber } from './houseRobber';
import { lcs } from './lcs';
import { birthdayParadox } from './birthdayParadox';
import { montyHall } from './montyHall';
import { bloomFilter } from './bloomFilter';
import { btreeVsLsm } from './btreeVsLsm';
import { lruCache } from './lruCache';
import { lfuCache } from './lfuCache';
import { medianFinder } from './medianFinder';
import { slidingWindowMedian } from './slidingWindowMedian';
import { ipo } from './ipo';

/** Add a new algorithm here and it shows up in the sidebar and home page. */
export const algorithms = [binarySearch, twoPointers, slidingWindow, bubbleSort, insertionSort, mergeSort, quickSort, bfsGrid, dfsIslands, houseRobber, lcs, birthdayParadox, montyHall, bloomFilter, btreeVsLsm, lruCache, lfuCache, medianFinder, slidingWindowMedian, ipo] as Algorithm[];

export const categories = ['Searching', 'Arrays', 'Sorting', 'Graphs', 'Dynamic Programming', 'Probability', 'Databases', 'Design'] as const;

export function findAlgorithm(id: string): Algorithm | undefined {
  return algorithms.find((a) => a.id === id);
}
