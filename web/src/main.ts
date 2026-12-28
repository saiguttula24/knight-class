import './older-phones';
import type { Type } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';

const start = (page: Type<unknown>) =>
  bootstrapApplication(page, appConfig).catch((error) => console.error(error));

/** The opponent that plays to teach is a page of its own, with another look. */
const isTeaching = (): boolean => /^#\/teach\b/.test(location.hash);

const wasTeaching = isTeaching();
addEventListener('hashchange', () => {
  if (isTeaching() !== wasTeaching) location.reload();
});

if (wasTeaching) void import('./app/teach/teach').then(({ Teach }) => start(Teach));
else void start(App);
