/// <reference types="vite/client" />
import '@angular/compiler';
// Uncomment the next two lines if your app uses Zone.js (not zoneless):
import 'zone.js';
import 'zone.js/testing';

import { ɵresolveComponentResources as resolveComponentResources } from '@angular/core';
import { getTestBed } from '@angular/core/testing';
import {
  BrowserTestingModule,
  platformBrowserTesting,
} from '@angular/platform-browser/testing';
import { beforeEach } from 'vitest';

if (!getTestBed().platform) {
  getTestBed().initTestEnvironment(
    BrowserTestingModule,
    platformBrowserTesting()
  );
}

const htmlTemplates = import.meta.glob('./**/*.html', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

beforeEach(async () => {
  await resolveComponentResources(async (url) => {
    if (url.endsWith('.css') || url.endsWith('.scss') || url.endsWith('.sass')) {
      return '';
    }

    const fileName = url.split('/').pop()!;
    const match = Object.entries(htmlTemplates).find(([path]) =>
      path.endsWith(`/${fileName}`)
    );

    if (match) {
      return match[1];
    }

    throw new Error(`Could not resolve Angular template: ${url}`);
  });
});