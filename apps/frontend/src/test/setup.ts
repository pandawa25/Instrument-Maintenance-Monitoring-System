import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Tanpa ini, DOM dari satu test "bocor" ke test berikutnya (elemen hasil
// render test A masih ada di document saat test B query by role/text).
afterEach(() => {
  cleanup();
});

// jsdom tidak mengimplementasikan ResizeObserver — recharts' <ResponsiveContainer>
// butuh ini untuk mount tanpa crash. Dimensinya tetap 0x0 di jsdom (getBoundingClientRect
// tidak di-mock), jadi isi chart (axis/bar) tidak akan ter-render; test yang pakai
// recharts cukup assert teks di luar <ResponsiveContainer> (judul, empty state, dll).
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as unknown as { ResizeObserver: typeof ResizeObserverStub }).ResizeObserver = ResizeObserverStub;
