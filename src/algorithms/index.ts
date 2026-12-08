import type { Algorithm } from '../core/types';
import { binarySearch } from './binarySearch';
import { twoPointers } from './twoPointers';
import { slidingWindow } from './slidingWindow';
import { bubbleSort } from './bubbleSort';
import { insertionSort } from './insertionSort';
import { mergeSort } from './mergeSort';
import { quickSort } from './quickSort';
import { bfsGrid } from './bfsGrid';

/** Add a new algorithm here and it shows up in the sidebar and home page. */
export const algorithms = [binarySearch, twoPointers, slidingWindow, bubbleSort, insertionSort, mergeSort, quickSort, bfsGrid] as Algorithm[];

export const categories = ['Searching', 'Arrays', 'Sorting', 'Graphs'] as const;

export function findAlgorithm(id: string): Algorithm | undefined {
  return algorithms.find((a) => a.id === id);
}
